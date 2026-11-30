import type { UpdateProfileDto } from '@freagram/shared';
import { MAX_TITLE_LENGTH } from '@freagram/shared';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

export class UpdateProfileBody implements UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, MAX_TITLE_LENGTH)
  name!: string;
}
