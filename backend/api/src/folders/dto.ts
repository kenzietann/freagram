import {
  type CreateFolderDto,
  MAX_FOLDER_NAME_LENGTH,
  type UpdateFolderDto,
} from '@freagram/shared';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';
import { NoNullCharacters, trimString } from '../common/validators';

export class CreateFolderBody implements CreateFolderDto {
  @Transform(trimString)
  @IsString()
  @Length(1, MAX_FOLDER_NAME_LENGTH)
  @NoNullCharacters()
  name!: string;

  /** `null` (or omitted) creates a top-level folder. */
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class UpdateFolderBody implements UpdateFolderDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, MAX_FOLDER_NAME_LENGTH)
  @NoNullCharacters()
  name?: string;

  /** `null` moves the folder to the top level; omit to leave it where it is. */
  @ValidateIf((body: UpdateFolderBody) => body.parentId !== null)
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}
