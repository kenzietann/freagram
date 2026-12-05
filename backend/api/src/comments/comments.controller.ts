import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe } from '../common/http';
import { CommentPersonModel, CommentThreadModel } from '../openapi/api.models';
import { ApiDiagramId, ApiErrors } from '../openapi/decorators';
import { CommentsService } from './comments.service';
import {
  CreateCommentThreadBody,
  EditCommentBody,
  ReplyToCommentBody,
  ResolveCommentThreadBody,
} from './dto';

const ApiThreadId = () =>
  ApiParam({
    name: 'threadId',
    description: 'The id of the comment that starts the thread.',
  });
const ApiCommentId = () =>
  ApiParam({ name: 'commentId', description: 'The id of one comment.' });

/**
 * Comments on a diagram. Anyone who can open the diagram reads them;
 * commenters, editors and the owner write them.
 */
@ApiTags('Comments')
@Controller('v1/diagrams/:id/comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  /** Every thread, open and resolved, oldest first. */
  @Get()
  @ApiDiagramId()
  @ApiOperation({ summary: 'List the comments on a diagram' })
  @ApiErrors(400, 403, 404)
  list(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<CommentThreadModel[]> {
    return this.comments.list(principal, id);
  }

  /**
   * Starts a thread, on a part of the drawing (`anchor`) or on the whole
   * diagram. People listed in `mentions` get an email that points to it.
   */
  @Post()
  @ApiDiagramId()
  @ApiOperation({ summary: 'Comment on a diagram' })
  @ApiErrors(400, 403, 404)
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: CreateCommentThreadBody,
  ): Promise<CommentThreadModel> {
    return this.comments.create(principal, id, body);
  }

  /** Who can be mentioned: the people who can open the diagram. */
  @Get('people')
  @ApiDiagramId()
  @ApiOperation({ summary: 'List people a comment can mention' })
  @ApiErrors(400, 403, 404)
  people(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<CommentPersonModel[]> {
    return this.comments.people(principal, id);
  }

  @Get(':threadId')
  @ApiDiagramId()
  @ApiThreadId()
  @ApiOperation({ summary: 'Get one comment thread' })
  @ApiErrors(400, 403, 404)
  thread(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('threadId', UuidPipe) threadId: string,
  ): Promise<CommentThreadModel> {
    return this.comments.thread(principal, id, threadId);
  }

  /** Replying to a resolved thread opens it again. */
  @Post(':threadId/replies')
  @ApiDiagramId()
  @ApiThreadId()
  @ApiOperation({ summary: 'Reply to a comment' })
  @ApiErrors(400, 403, 404)
  reply(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('threadId', UuidPipe) threadId: string,
    @Body() body: ReplyToCommentBody,
  ): Promise<CommentThreadModel> {
    return this.comments.reply(principal, id, threadId, body);
  }

  @Post(':threadId/resolve')
  @HttpCode(200)
  @ApiDiagramId()
  @ApiThreadId()
  @ApiOperation({ summary: 'Resolve or reopen a comment thread' })
  @ApiErrors(400, 403, 404)
  resolve(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('threadId', UuidPipe) threadId: string,
    @Body() body: ResolveCommentThreadBody,
  ): Promise<CommentThreadModel> {
    return this.comments.resolve(principal, id, threadId, body.resolved);
  }

  /** Only the comment's author can change its words. */
  @Patch('items/:commentId')
  @ApiDiagramId()
  @ApiCommentId()
  @ApiOperation({ summary: 'Change a comment' })
  @ApiErrors(400, 403, 404)
  edit(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('commentId', UuidPipe) commentId: string,
    @Body() body: EditCommentBody,
  ): Promise<CommentThreadModel> {
    return this.comments.edit(principal, id, commentId, body.body);
  }

  /**
   * Its author or the diagram's owner can remove a comment. Removing the
   * first comment of a thread removes the whole thread.
   */
  @Delete('items/:commentId')
  @HttpCode(204)
  @ApiDiagramId()
  @ApiCommentId()
  @ApiOperation({ summary: 'Remove a comment' })
  @ApiNoContentResponse({ description: 'Removed.' })
  @ApiErrors(400, 403, 404)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('commentId', UuidPipe) commentId: string,
  ): Promise<void> {
    return this.comments.remove(principal, id, commentId);
  }
}
