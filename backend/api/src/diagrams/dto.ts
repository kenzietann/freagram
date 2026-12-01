import {
  type CreateDiagramDto,
  DEFAULT_PAGE_SIZE,
  DIAGRAM_LAYOUTS,
  DIAGRAM_SORT_FIELDS,
  DIAGRAM_THEMES,
  type DiagramLayout,
  type DiagramSortField,
  type DiagramTheme,
  type ListDiagramsQuery,
  MAX_PAGE_SIZE,
  MAX_TITLE_LENGTH,
  type MoveDiagramDto,
  type SortOrder,
  type UpdateDiagramDto,
} from '@freagram/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  IsDiagramCode,
  NoNullCharacters,
  toBoolean,
  trimString,
} from '../common/validators';

export class CreateDiagramBody implements CreateDiagramDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, MAX_TITLE_LENGTH)
  @NoNullCharacters()
  title?: string;

  @IsOptional()
  @IsDiagramCode()
  code?: string;

  /** `null` (or omitted) creates the diagram at the top level. */
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @IsOptional()
  @IsIn(DIAGRAM_THEMES)
  theme?: DiagramTheme;

  @IsOptional()
  @IsIn(DIAGRAM_LAYOUTS)
  layout?: DiagramLayout;
}

export class UpdateDiagramBody implements UpdateDiagramDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, MAX_TITLE_LENGTH)
  @NoNullCharacters()
  title?: string;

  @IsOptional()
  @IsDiagramCode()
  code?: string;

  @IsOptional()
  @IsIn(DIAGRAM_THEMES)
  theme?: DiagramTheme;

  @IsOptional()
  @IsIn(DIAGRAM_LAYOUTS)
  layout?: DiagramLayout;

  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  /** `null` moves the diagram to the top level; omit to leave it where it is. */
  @ValidateIf((body: UpdateDiagramBody) => body.folderId !== null)
  @IsOptional()
  @IsUUID()
  folderId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;

  /**
   * Marks this state as a point of its own in the version history (what
   * "Save" does), instead of letting it merge with the surrounding autosaves.
   */
  @IsOptional()
  @IsBoolean()
  checkpoint?: boolean;
}

export class RestoreVersionBody {
  /** Optional: fail with 409 unless the diagram is still at this version. */
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}

export class ListVersionsParams {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}

export class MoveDiagramBody implements MoveDiagramDto {
  @ValidateIf((body: MoveDiagramBody) => body.folderId !== null)
  @IsUUID()
  folderId!: string | null;
}

export class ListDiagramsParams implements ListDiagramsQuery {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NoNullCharacters()
  search?: string;

  @IsOptional()
  @Matches(
    /^(root|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
    { message: 'folderId must be a folder id or "root"' },
  )
  folderId?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  favorite?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  trashed?: boolean;

  /** `true` lists what other people shared with the caller. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  shared?: boolean;

  @IsOptional()
  @IsIn(DIAGRAM_SORT_FIELDS)
  sort?: DiagramSortField;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: SortOrder;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number = DEFAULT_PAGE_SIZE;
}

export class DeleteDiagramParams {
  /** `true` permanently deletes a diagram that is already in the trash. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  permanent?: boolean;
}
