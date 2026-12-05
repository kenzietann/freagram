import {
  COMMENT_ANCHOR_TYPES,
  type CommentAnchorDto,
  type CommentAnchorType,
  type CreateCommentThreadDto,
  type EditCommentDto,
  MAX_ANCHOR_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_COMMENT_MENTIONS,
  type ReplyToCommentDto,
  type ResolveCommentThreadDto,
} from '@freagram/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { NoNullCharacters } from '../common/validators';

/** Trims the ends of a comment; what is inside stays as it was typed. */
function trimComment({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CommentAnchorBody implements CommentAnchorDto {
  @IsIn(COMMENT_ANCHOR_TYPES)
  type!: CommentAnchorType;

  /** The id Mermaid gives the part: a node's id, an edge's `L_a_b_0`… */
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_ANCHOR_LENGTH)
  @NoNullCharacters()
  id!: string;

  /** The text the part shows, to find it again if its id changes. */
  @IsString()
  @MaxLength(MAX_ANCHOR_LENGTH)
  @NoNullCharacters()
  label!: string;
}

export class CreateCommentThreadBody implements CreateCommentThreadDto {
  @Transform(trimComment)
  @IsString()
  @MinLength(1, { message: 'A comment cannot be empty' })
  @MaxLength(MAX_COMMENT_LENGTH)
  @NoNullCharacters()
  body!: string;

  /** Leave out, or null, for a comment on the whole diagram. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CommentAnchorBody)
  anchor?: CommentAnchorBody | null;

  /** Ids of people named in the comment, who get an email about it. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_COMMENT_MENTIONS)
  @IsUUID('all', { each: true })
  mentions?: string[];
}

export class ReplyToCommentBody implements ReplyToCommentDto {
  @Transform(trimComment)
  @IsString()
  @MinLength(1, { message: 'A comment cannot be empty' })
  @MaxLength(MAX_COMMENT_LENGTH)
  @NoNullCharacters()
  body!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_COMMENT_MENTIONS)
  @IsUUID('all', { each: true })
  mentions?: string[];
}

export class EditCommentBody implements EditCommentDto {
  @Transform(trimComment)
  @IsString()
  @MinLength(1, { message: 'A comment cannot be empty' })
  @MaxLength(MAX_COMMENT_LENGTH)
  @NoNullCharacters()
  body!: string;
}

export class ResolveCommentThreadBody implements ResolveCommentThreadDto {
  @IsBoolean()
  resolved!: boolean;
}
