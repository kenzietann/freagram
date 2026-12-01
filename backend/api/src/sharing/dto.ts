import {
  type CreateShareLinkDto,
  type InviteCollaboratorDto,
  MAX_EMAIL_LENGTH,
  SHARE_ROLES,
  type ShareRole,
  type UpdateShareRoleDto,
} from '@freagram/shared';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsISO8601,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { NoNullCharacters, trimString } from '../common/validators';

export class InviteCollaboratorBody implements InviteCollaboratorDto {
  @Transform(trimString)
  @IsString()
  @MaxLength(MAX_EMAIL_LENGTH)
  @NoNullCharacters()
  @IsEmail({}, { message: 'email must be an email address' })
  email!: string;

  @IsIn(SHARE_ROLES)
  role!: ShareRole;
}

export class UpdateShareRoleBody implements UpdateShareRoleDto {
  @IsIn(SHARE_ROLES)
  role!: ShareRole;
}

export class CreateShareLinkBody implements CreateShareLinkDto {
  @IsIn(SHARE_ROLES)
  role!: ShareRole;

  /** ISO 8601, in the future. Omit or send null for a link without expiry. */
  @ValidateIf((body: CreateShareLinkBody) => body.expiresAt !== null)
  @IsOptional()
  @IsISO8601(
    { strict: true },
    { message: 'expiresAt must be an ISO 8601 date-time' },
  )
  expiresAt?: string | null;
}
