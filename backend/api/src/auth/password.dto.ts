import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type PasswordSignInDto,
  type PasswordSignUpDto,
  USERNAME_PATTERN,
} from '@freagram/shared';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { NoNullCharacters, trimString } from '../common/validators';

const lowerTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class PasswordSignUpBody implements PasswordSignUpDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 200)
  @NoNullCharacters()
  name!: string;

  @Transform(lowerTrim)
  @IsString()
  @Matches(USERNAME_PATTERN, {
    message: 'username must be 3 to 30 lower-case letters, digits, "_" or "-"',
  })
  username!: string;

  @Transform(lowerTrim)
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  @NoNullCharacters()
  password!: string;

  /** No account without agreeing to the privacy policy. */
  @IsBoolean()
  @Equals(true, { message: 'acceptPrivacy must be true' })
  acceptPrivacy!: boolean;
}

export class PasswordSignInBody implements PasswordSignInDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 320)
  identifier!: string;

  @IsString()
  @Length(1, PASSWORD_MAX_LENGTH)
  password!: string;
}

export class ForgotPasswordBody {
  @Transform(lowerTrim)
  @IsEmail()
  @MaxLength(320)
  email!: string;
}

export class ResetPasswordBody {
  @IsString()
  @Length(20, 200)
  token!: string;

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  @NoNullCharacters()
  password!: string;
}

export class VerifyEmailBody {
  @IsString()
  @Length(20, 200)
  token!: string;
}

/** A sign-up's link, and the password chosen with it. */
export class ConfirmSignupBody {
  @IsString()
  @Length(20, 200)
  token!: string;

  @IsString()
  @Length(1, PASSWORD_MAX_LENGTH)
  password!: string;
}

export class ChangePasswordBody {
  /** Needed when the account already has a password. */
  @IsOptional()
  @IsString()
  @Length(1, PASSWORD_MAX_LENGTH)
  currentPassword?: string;

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  @NoNullCharacters()
  newPassword!: string;
}
