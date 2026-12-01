import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DiagramDto } from '@freagram/shared';
import type { Response } from 'express';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe, parseIfMatch } from '../common/http';
import {
  DiagramModel,
  PaginatedDiagramsModel,
  TrashEmptiedModel,
} from '../openapi/api.models';
import { ApiDiagramId, ApiErrors, ApiIfMatch } from '../openapi/decorators';
import { DiagramsService } from './diagrams.service';
import {
  CreateDiagramBody,
  DeleteDiagramParams,
  ListDiagramsParams,
  MoveDiagramBody,
  UpdateDiagramBody,
} from './dto';

function withEtag(response: Response, diagram: DiagramDto): DiagramDto {
  response.setHeader('ETag', `"${diagram.version}"`);
  return diagram;
}

@ApiTags('Diagrams')
@Controller('v1/diagrams')
export class DiagramsController {
  constructor(private readonly diagrams: DiagramsService) {}

  /**
   * Your own diagrams, newest edits first — or, with `shared=true`, the ones
   * other people shared with you. `search` looks at titles and at the Mermaid
   * code. Lists never contain the code itself, only an excerpt.
   */
  @Get()
  @ApiOperation({ summary: 'List and search diagrams' })
  @ApiErrors(400, 403)
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ListDiagramsParams,
  ): Promise<PaginatedDiagramsModel> {
    return this.diagrams.list(principal, query);
  }

  /**
   * Everything is optional: without a body you get an untitled diagram with
   * a small example in it.
   */
  @Post()
  @ApiOperation({ summary: 'Create a diagram' })
  @ApiErrors(400, 403, 404)
  async create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateDiagramBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(response, await this.diagrams.create(principal, body));
  }

  /** The diagram with its Mermaid code. The `ETag` is its version. */
  @Get(':id')
  @ApiDiagramId()
  @ApiOperation({ summary: 'Get a diagram' })
  @ApiErrors(400, 403, 404)
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(response, await this.diagrams.get(principal, id));
  }

  /**
   * Changes any of title, code, theme, layout, favourite and folder; fields
   * you leave out stay as they are.
   *
   * Changing `code` replaces the whole source and requires the `version` you
   * started from (in the body, or as `If-Match`). If the diagram has changed
   * since, nothing is written and you get 409 `version_conflict`.
   */
  @Patch(':id')
  @ApiDiagramId()
  @ApiIfMatch()
  @ApiOperation({ summary: 'Update a diagram: code, title, look' })
  @ApiErrors(400, 403, 404, 409, 428)
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: UpdateDiagramBody,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(
      response,
      await this.diagrams.update(principal, id, body, parseIfMatch(ifMatch)),
    );
  }

  /** Files the diagram in one of your folders, or at the top level (`null`). */
  @Post(':id/move')
  @HttpCode(200)
  @ApiDiagramId()
  @ApiOperation({ summary: 'Move a diagram to a folder' })
  @ApiErrors(400, 403, 404)
  async move(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: MoveDiagramBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(
      response,
      await this.diagrams.update(principal, id, { folderId: body.folderId }),
    );
  }

  /** Takes a diagram back out of the trash. */
  @Post(':id/restore')
  @HttpCode(200)
  @ApiDiagramId()
  @ApiOperation({ summary: 'Restore a diagram from the trash' })
  @ApiErrors(400, 403, 404)
  async restore(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(response, await this.diagrams.restore(principal, id));
  }

  /**
   * Copies a diagram you can see into your own diagrams. A copy of someone
   * else's diagram is yours alone and starts at the top level.
   */
  @Post(':id/duplicate')
  @ApiDiagramId()
  @ApiOperation({ summary: 'Duplicate a diagram' })
  @ApiErrors(400, 403, 404)
  async duplicate(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    return withEtag(response, await this.diagrams.duplicate(principal, id));
  }

  /**
   * Moves the diagram to the trash, where it can be restored for 30 days.
   * With `?permanent=true` a diagram that is already in the trash is deleted
   * for good, with its history.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiDiagramId()
  @ApiNoContentResponse({ description: 'Done.' })
  @ApiOperation({ summary: 'Delete a diagram (to the trash)' })
  @ApiErrors(400, 403, 404, 409)
  async remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() params: DeleteDiagramParams,
  ): Promise<void> {
    if (params.permanent) {
      await this.diagrams.deletePermanently(principal, id);
    } else {
      await this.diagrams.trash(principal, id);
    }
  }
}

@ApiTags('Diagrams')
@Controller('v1/trash')
export class TrashController {
  constructor(private readonly diagrams: DiagramsService) {}

  /** Permanently deletes everything in your trash. Cannot be undone. */
  @Delete()
  @ApiOperation({ summary: 'Empty the trash' })
  @ApiErrors(403)
  empty(@CurrentPrincipal() principal: Principal): Promise<TrashEmptiedModel> {
    return this.diagrams.emptyTrash(principal);
  }
}
