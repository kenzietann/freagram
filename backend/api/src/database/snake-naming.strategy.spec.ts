import { SnakeNamingStrategy, snakeCase } from './snake-naming.strategy';

describe('snakeCase', () => {
  it.each([
    ['createdAt', 'created_at'],
    ['avatarUrl', 'avatar_url'],
    ['providerUserId', 'provider_user_id'],
    ['OAuthAccount', 'o_auth_account'],
    ['already_snake', 'already_snake'],
    ['isFavorite', 'is_favorite'],
  ])('%s -> %s', (input, expected) => {
    expect(snakeCase(input)).toBe(expected);
  });
});

describe('SnakeNamingStrategy', () => {
  const strategy = new SnakeNamingStrategy();

  it('snake-cases column names and respects explicit names', () => {
    expect(strategy.columnName('avatarUrl', undefined, [])).toBe('avatar_url');
    expect(strategy.columnName('avatarUrl', 'custom', [])).toBe('custom');
  });

  it('builds join column names from the relation and referenced column', () => {
    expect(strategy.joinColumnName('owner', 'id')).toBe('owner_id');
    expect(strategy.joinColumnName('createdByUser', 'id')).toBe(
      'created_by_user_id',
    );
  });

  it('prefixes embedded columns', () => {
    expect(strategy.columnName('line1', undefined, ['billingAddress'])).toBe(
      'billing_address_line1',
    );
  });
});
