import {
  API_SCOPES,
  type ApiScope,
  type OAuthDecisionDto,
} from '@freagram/shared';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * The consent page's answer: the authorization request it was shown, sent
 * back as it came (the server checks it all again), and the person's choice.
 */
export class OAuthDecisionBody implements OAuthDecisionDto {
  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(API_SCOPES, { each: true })
  scopes?: ApiScope[];

  @IsOptional() @IsString() @MaxLength(64) response_type?: string;
  @IsOptional() @IsString() @MaxLength(2048) client_id?: string;
  @IsOptional() @IsString() @MaxLength(2048) redirect_uri?: string;
  @IsOptional() @IsString() @MaxLength(1024) scope?: string;
  @IsOptional() @IsString() @MaxLength(2048) state?: string;
  @IsOptional() @IsString() @MaxLength(256) code_challenge?: string;
  @IsOptional() @IsString() @MaxLength(32) code_challenge_method?: string;
  @IsOptional() @IsString() @MaxLength(2048) resource?: string;
}
