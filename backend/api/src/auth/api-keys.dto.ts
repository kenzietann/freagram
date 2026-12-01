import {
  API_SCOPES,
  type ApiScope,
  type CreateApiKeyDto,
  MAX_API_KEY_NAME_LENGTH,
} from '@freagram/shared';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  Length,
} from 'class-validator';
import { NoNullCharacters, trimString } from '../common/validators';

export class CreateApiKeyBody implements CreateApiKeyDto {
  /** What the key is for, e.g. the agent or script that will use it. */
  @Transform(trimString)
  @IsString()
  @Length(1, MAX_API_KEY_NAME_LENGTH)
  @NoNullCharacters()
  name!: string;

  /** What the key may do. At least one. */
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(API_SCOPES, { each: true })
  scopes!: ApiScope[];
}
