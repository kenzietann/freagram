import { BadRequestException } from '@nestjs/common';
import { escapeLike, parseIfMatch } from './http';

describe('parseIfMatch', () => {
  it.each([
    ['"7"', 7],
    ['7', 7],
    ['W/"12"', 12],
    ['  "3"  ', 3],
  ])('%j -> %d', (header, expected) => {
    expect(parseIfMatch(header)).toBe(expected);
  });

  it('treats a missing header and * as no precondition', () => {
    expect(parseIfMatch(undefined)).toBeUndefined();
    expect(parseIfMatch('*')).toBeUndefined();
    expect(parseIfMatch('')).toBeUndefined();
  });

  it.each(['abc', '"1", "2"', '-1', '1.5', '"99999999999"'])(
    'rejects %j',
    (header) => {
      expect(() => parseIfMatch(header)).toThrow(BadRequestException);
    },
  );
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards so user input is matched literally', () => {
    expect(escapeLike('100%_done\\')).toBe('100\\%\\_done\\\\');
    expect(escapeLike('plain')).toBe('plain');
  });
});
