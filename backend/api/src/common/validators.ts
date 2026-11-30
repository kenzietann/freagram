import { isWithinDiagramLimit } from '@freagram/shared';
import { type ValidationOptions, registerDecorator } from 'class-validator';

function hasNullCharacter(value: string): boolean {
  return value.includes('\u0000');
}

/** Trims strings; leaves every other value for the validators to reject. */
export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Query-string booleans: only the literal strings `true` and `false`. */
export function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
}

/**
 * Mermaid source: a string of at most 1 MB (UTF-8), without NUL characters
 * (PostgreSQL text cannot store them).
 */
export function IsDiagramCode(options?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isDiagramCode',
      target: target.constructor,
      propertyName,
      options: {
        message: 'code must be Mermaid source text of at most 1 MB',
        ...options,
      },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          isWithinDiagramLimit(value) &&
          !hasNullCharacter(value),
      },
    });
  };
}

/** Rejects NUL characters, which PostgreSQL cannot store in text columns. */
export function NoNullCharacters(options?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'noNullCharacters',
      target: target.constructor,
      propertyName,
      options: {
        message: `${propertyName} contains an invalid character`,
        ...options,
      },
      validator: {
        validate: (value: unknown) =>
          typeof value !== 'string' || !hasNullCharacter(value),
      },
    });
  };
}
