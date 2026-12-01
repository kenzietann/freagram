import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe, parseIfMatch } from '../common/http';
import {
  DiagramModel,
  PaginatedVersionsModel,
  VersionModel,
} from '../openapi/api.models';
import { ApiDiagramId, ApiErrors, ApiIfMatch } from '../openapi/decorators';
import { DiagramsService } from './diagrams.service';
import { ListVersionsParams, RestoreVersionBody } from './dto';
import { VersionsService } from './versions.service';

const ApiVersionId = () =>
  ApiParam({
    name: 'versionId',
    format: 'uuid',
    description: 'An entry of the history (its `id`, not its number).',
  });

@ApiTags('Versions')
@Controller('v1/diagrams/:id/versions')
export class VersionsController {
  constructor(
    private readonly versions: VersionsService,
    private readonly diagrams: DiagramsService,
  ) {}

  /**
   * The diagram's history, newest first, without the code. For people who
   * can edit the diagram.
   */
  @Get()
  @ApiDiagramId()
  @ApiOperation({ summary: "List a diagram's versions" })
  @ApiErrors(400, 403, 404)
  list(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() query: ListVersionsParams,
  ): Promise<PaginatedVersionsModel> {
    return this.versions.list(principal, id, query.page, query.pageSize);
  }

  /** One version, with the Mermaid code as it was. */
  @Get(':versionId')
  @ApiDiagramId()
  @ApiVersionId()
  @ApiOperation({ summary: 'Get one version' })
  @ApiErrors(400, 403, 404)
  get(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('versionId', UuidPipe) versionId: string,
  ): Promise<VersionModel> {
    return this.versions.get(principal, id, versionId);
  }

  /**
   * Makes this version the current one. Nothing is lost: the restored state
   * is added to the history as a new entry.
   */
  @Post(':versionId/restore')
  @HttpCode(200)
  @ApiDiagramId()
  @ApiVersionId()
  @ApiIfMatch()
  @ApiOperation({ summary: 'Restore a version' })
  @ApiErrors(400, 403, 404, 409)
  async restore(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Param('versionId', UuidPipe) versionId: string,
    @Body() body: RestoreVersionBody,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiagramModel> {
    const diagram = await this.diagrams.restoreVersion(
      principal,
      id,
      versionId,
      body.version ?? parseIfMatch(ifMatch),
    );
    response.setHeader('ETag', `"${diagram.version}"`);
    return diagram;
  }
}
