import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type { FolderDto } from '@freagram/shared';
import { CurrentPrincipal } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe } from '../common/http';
import { CreateFolderBody, UpdateFolderBody } from './dto';
import { FoldersService } from './folders.service';

@Controller('v1/folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  list(@CurrentPrincipal() principal: Principal): Promise<FolderDto[]> {
    return this.folders.list(principal.userId);
  }

  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Body() body: CreateFolderBody,
  ): Promise<FolderDto> {
    return this.folders.create(principal.userId, body);
  }

  @Patch(':id')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Body() body: UpdateFolderBody,
  ): Promise<FolderDto> {
    return this.folders.update(principal.userId, id, body);
  }

  /** Deletes the folder tree; the diagrams inside move to the trash. */
  @Delete(':id')
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
  ): Promise<{ trashed: number }> {
    return this.folders.remove(principal.userId, id);
  }
}
