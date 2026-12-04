import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import type { Response } from 'express';
import {
  CurrentPrincipal,
  OptionalPrincipal,
  Public,
  RequireScope,
} from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe } from '../common/http';
import {
  CollaboratorModel,
  DiagramSharingModel,
  InvitationModel,
  InviteResultModel,
  JoinedDiagramModel,
  ShareLinkModel,
  SharedDiagramModel,
} from '../openapi/api.models';
import {
  ApiDiagramId,
  ApiErrors,
  ApiPublicAccess,
} from '../openapi/decorators';
import {
  CreateShareLinkBody,
  InviteCollaboratorBody,
  UpdateShareRoleBody,
} from './dto';
import { fileName, matches, send } from '../render/image-response';
import { RenderService } from '../render/render.service';
import { SharingService } from './sharing.service';

/** How long an embedded picture may be kept before it is asked for again. */
const EMBED_MAX_AGE_SECONDS = 300;

/** `me` stands for the caller, so that "leave" needs no id lookup. */
function resolveUserId(value: string, principal: Principal): string {
  if (value === 'me') return principal.userId;
  if (!isUUID(value)) {
    throw new BadRequestException({
      code: 'invalid_id',
      message: 'The id in the URL is not a valid UUID',
    });
  }
  return value;
}

const ApiShareToken = () =>
  ApiParam({
    name: 'token',
    description: 'The last part of a share link (`…/s/<token>`).',
  });

/** Who a diagram is shared with. Everything here is for the owner only. */
@ApiTags('Sharing')
@Controller('v1/diagrams/:id')
export class SharingController {
  constructor(private readonly sharing: SharingService) {}

  /** Collaborators, pending invitations and share links in one call. */
  @Get('sharing')
  // Share-link tokens and people's addresses: as much as sharing itself.
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: 'See who a diagram is shared with' })
  @ApiErrors(400, 403, 404)
  overview(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<DiagramSharingModel> {
    return this.sharing.overview(principal, id);
  }

  /**
   * Invites someone by email as viewer or editor. The answer is an
   * invitation whether or not the address has an account; someone with a
   * verified address has access at once. Inviting the same address again
   * changes the role. With an API key this needs the `diagrams:share` scope.
   */
  @Post('collaborators')
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: 'Invite a collaborator by email' })
  @ApiErrors(400, 403, 404)
  invite(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: InviteCollaboratorBody,
  ): Promise<InviteResultModel> {
    return this.sharing.invite(principal, id, body);
  }

  @Patch('collaborators/:userId')
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: "Change a collaborator's role" })
  @ApiErrors(400, 403, 404)
  setCollaboratorRole(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('userId', UuidPipe) userId: string,
    @Body() body: UpdateShareRoleBody,
  ): Promise<CollaboratorModel> {
    return this.sharing.setCollaboratorRole(principal, id, userId, body.role);
  }

  /**
   * Removes a person's access. The owner can remove anyone; anyone can
   * remove themselves with `collaborators/me`.
   */
  @Delete('collaborators/:userId')
  @HttpCode(204)
  @ApiDiagramId()
  @ApiParam({
    name: 'userId',
    description: 'A user id, or `me` to give up your own access.',
  })
  @ApiNoContentResponse({ description: 'Done.' })
  @ApiOperation({ summary: "Remove a person's access (or leave)" })
  @ApiErrors(400, 403, 404)
  removeCollaborator(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    return this.sharing.removeCollaborator(
      principal,
      id,
      resolveUserId(userId, principal),
    );
  }

  @Patch('invitations/:invitationId')
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: 'Change the role of a pending invitation' })
  @ApiErrors(400, 403, 404)
  setInvitationRole(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('invitationId', UuidPipe) invitationId: string,
    @Body() body: UpdateShareRoleBody,
  ): Promise<InvitationModel> {
    return this.sharing.setInvitationRole(
      principal,
      id,
      invitationId,
      body.role,
    );
  }

  @Delete('invitations/:invitationId')
  @HttpCode(204)
  @ApiDiagramId()
  @ApiNoContentResponse({ description: 'Done.' })
  @ApiOperation({ summary: 'Cancel a pending invitation' })
  @ApiErrors(400, 403, 404)
  cancelInvitation(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('invitationId', UuidPipe) invitationId: string,
  ): Promise<void> {
    return this.sharing.cancelInvitation(principal, id, invitationId);
  }

  /** The diagram's links that have not been revoked, oldest first. */
  @Get('share-links')
  // Share-link tokens and people's addresses: as much as sharing itself.
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: "List a diagram's share links" })
  @ApiErrors(400, 403, 404)
  listLinks(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<ShareLinkModel[]> {
    return this.sharing.listLinks(principal, id);
  }

  /**
   * Creates a link (`url`) that shows the diagram to anyone who has it,
   * without an account. With role `editor`, signed-in holders can also edit.
   * Give it an `expiresAt` to make it temporary.
   */
  @Post('share-links')
  @RequireScope('diagrams:share')
  @ApiDiagramId()
  @ApiOperation({ summary: 'Create a share link' })
  @ApiErrors(400, 403, 404)
  createLink(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: CreateShareLinkBody,
  ): Promise<ShareLinkModel> {
    return this.sharing.createLink(principal, id, body);
  }

  /**
   * Revokes a link: it stops working at once, also for people who added the
   * diagram to their account through it.
   */
  @Delete('share-links/:linkId')
  @HttpCode(204)
  @ApiDiagramId()
  @ApiParam({ name: 'linkId', format: 'uuid', description: "The link's `id`." })
  @ApiNoContentResponse({ description: 'Done.' })
  @ApiOperation({ summary: 'Revoke a share link' })
  @ApiErrors(400, 403, 404)
  revokeLink(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('linkId', UuidPipe) linkId: string,
  ): Promise<void> {
    return this.sharing.revokeLink(principal, id, linkId);
  }
}

/** The receiving end of a share link. */
@ApiTags('Sharing')
@Controller('v1/shared')
export class SharedController {
  constructor(
    private readonly sharing: SharingService,
    private readonly renders: RenderService,
  ) {}

  /**
   * The diagram behind a link as a picture (SVG or PNG), always its latest
   * saved version, for putting into a README or a page. Public: the link
   * itself is the permission, and revoking it stops the picture too.
   */
  @Public()
  @Get(':token/image.:format')
  @ApiShareToken()
  @ApiParam({ name: 'format', enum: ['svg', 'png'] })
  @ApiResponse({
    status: 200,
    description: 'The picture.',
    content: {
      'image/svg+xml': { schema: { type: 'string' } },
      'image/png': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 304, description: 'You already have this picture.' })
  @ApiOperation({ summary: 'A share link as a picture, for embedding' })
  @ApiPublicAccess(404, 422, 503, 504)
  async image(
    @Param('token') token: string,
    @Param('format') format: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    if (format !== 'svg' && format !== 'png') {
      throw new NotFoundException({
        code: 'not_found',
        message: 'Pictures are .svg or .png',
      });
    }
    const diagram = await this.sharing.linkedDiagram(token);
    // Counted per diagram while drawn: many viewers of one picture wait
    // for one drawing, not one each.
    const { image, etag, title } = await this.renders.renderStored(
      `diagram:${diagram.id}`,
      diagram,
      { format },
    );
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    // Short, so that an edit shows within minutes wherever it is embedded.
    response.setHeader(
      'Cache-Control',
      `public, max-age=${EMBED_MAX_AGE_SECONDS}`,
    );
    response.setHeader('ETag', etag);
    if (matches(ifNoneMatch, etag)) {
      response.status(304).end();
      return;
    }
    send(response, image, fileName(title, image.mimeType));
  }

  /** The diagram behind a link. Public: the link itself is the permission. */
  @Public()
  @Get(':token')
  @ApiShareToken()
  @ApiOperation({ summary: 'Open a share link' })
  @ApiPublicAccess(404)
  open(
    @OptionalPrincipal() principal: Principal | undefined,
    @Param('token') token: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SharedDiagramModel> {
    // Shared diagrams are private documents with a secret address: keep
    // them out of search engines.
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return this.sharing.open(token, principal);
  }

  /** Adds the diagram to the caller's "Shared with me". */
  @Post(':token/join')
  @HttpCode(200)
  @ApiShareToken()
  @ApiOperation({ summary: 'Add a shared diagram to your account' })
  @ApiErrors(403, 404)
  join(
    @CurrentPrincipal() principal: Principal,
    @Param('token') token: string,
  ): Promise<JoinedDiagramModel> {
    return this.sharing.join(token, principal);
  }
}
