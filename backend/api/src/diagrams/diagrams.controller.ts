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
import type {
  DiagramDto,
  DiagramSummaryDto,
  Paginated,
} from '@freagram/shared';
import type { Response } from 'express';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe, parseIfMatch } from '../common/http';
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

@Controller('v1/diagrams')
export class DiagramsController {
  constructor(private readonly diagrams: DiagramsService) {}

  @Get()
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: ListDiagramsParams,
  ): Promise<Paginated<DiagramSummaryDto>> {
    return this.diagrams.list(principal, query);
  }

  @Post()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateDiagramBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(response, await this.diagrams.create(principal, body));
  }

  @Get(':id')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(response, await this.diagrams.get(principal, id));
  }

  /**
   * Updates title, code, theme, layout, favourite and/or folder. Changing
   * `code` requires the base `version` (body) or an `If-Match` header and
   * fails with 409 `version_conflict` if the diagram has moved on.
   */
  @Patch(':id')
  async update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: UpdateDiagramBody,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(
      response,
      await this.diagrams.update(principal, id, body, parseIfMatch(ifMatch)),
    );
  }

  @Post(':id/move')
  @HttpCode(200)
  async move(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: MoveDiagramBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(
      response,
      await this.diagrams.update(principal, id, { folderId: body.folderId }),
    );
  }

  @Post(':id/restore')
  @HttpCode(200)
  async restore(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(response, await this.diagrams.restore(principal, id));
  }

  @Post(':id/duplicate')
  async duplicate(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramDto> {
    return withEtag(response, await this.diagrams.duplicate(principal, id));
  }

  /**
   * Moves the diagram to the trash (restorable for 30 days). With
   * `?permanent=true` a diagram that is already in the trash is deleted for
   * good.
   */
  @Delete(':id')
  @HttpCode(204)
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

@Controller('v1/trash')
export class TrashController {
  constructor(private readonly diagrams: DiagramsService) {}

  /** Permanently deletes everything in the caller's trash. */
  @Delete()
  empty(
    @CurrentPrincipal() principal: Principal,
  ): Promise<{ deleted: number }> {
    return this.diagrams.emptyTrash(principal);
  }
}
