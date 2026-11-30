import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';

/** Validates `:id`-style route parameters with a consistent error body. */
export const UuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({
      code: 'invalid_id',
      message: 'The id in the URL is not a valid UUID',
    }),
});

/** Escapes the wildcard characters of a SQL LIKE / ILIKE pattern. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/**
 * Reads the diagram version out of an `If-Match` header. Accepts `"7"`,
 * `W/"7"` and a bare `7`; `*` (match anything) and a missing header both mean
 * "no precondition".
 */
export function parseIfMatch(header: string | undefined): number | undefined {
  if (header === undefined) return undefined;
  const value = header.trim();
  if (value === '' || value === '*') return undefined;
  const match = /^(?:W\/)?"?(\d{1,9})"?$/.exec(value);
  if (!match) {
    throw new BadRequestException({
      code: 'invalid_if_match',
      message:
        'If-Match must be the diagram version, for example If-Match: "7"',
    });
  }
  return Number(match[1]);
}
