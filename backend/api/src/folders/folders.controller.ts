import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe } from '../common/http';
import { FolderModel, FolderRemovedModel } from '../openapi/api.models';
import { ApiErrors } from '../openapi/decorators';
import { CreateFolderBody, UpdateFolderBody } from './dto';
import { FoldersService } from './folders.service';

const ApiFolderId = () =>
  ApiParam({ name: 'id', format: 'uuid', description: 'The folder.' });

@ApiTags('Folders')
@Controller('v1/folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  /** All of your folders as a flat list; `parentId` gives the tree. */
  @Get()
  @ApiOperation({ summary: 'List folders' })
  @ApiErrors(403)
  list(@CurrentPrincipal() principal: Principal): Promise<FolderModel[]> {
    return this.folders.list(principal.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a folder' })
  @ApiErrors(400, 403, 404, 409)
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateFolderBody,
  ): Promise<FolderModel> {
    return this.folders.create(principal.userId, body);
  }

  /** Renames the folder and/or moves it under another one. */
  @Patch(':id')
  @ApiFolderId()
  @ApiOperation({ summary: 'Rename or move a folder' })
  @ApiErrors(400, 403, 404, 409)
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: UpdateFolderBody,
  ): Promise<FolderModel> {
    return this.folders.update(principal.userId, id, body);
  }

  /**
   * Deletes the folder and its sub-folders. The diagrams inside are not
   * lost: they move to the trash.
   */
  @Delete(':id')
  @ApiFolderId()
  @ApiOperation({ summary: 'Delete a folder' })
  @ApiErrors(400, 403, 404)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<FolderRemovedModel> {
    return this.folders.remove(principal.userId, id);
  }
}
