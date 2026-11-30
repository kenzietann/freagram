import { AppConfig } from '../config/app-config';
import { CsrfService } from './csrf.service';

function serviceWithSecret(secret: string) {
  return new CsrfService(
    AppConfig.fromEnv({
      DATABASE_URL: 'postgres://u:p@localhost/db',
      JWT_SECRET: secret,
    }),
  );
}

describe('CsrfService', () => {
  const csrf = serviceWithSecret('a'.repeat(40));

  it('accepts a token issued for the same session', () => {
    const token = csrf.issue('session-1');
    expect(csrf.verify(token, token, 'session-1')).toBe(true);
  });

  it('rejects a missing header or cookie', () => {
    const token = csrf.issue('session-1');
    expect(csrf.verify(undefined, token, 'session-1')).toBe(false);
    expect(csrf.verify(token, undefined, 'session-1')).toBe(false);
  });

  it('rejects a header that does not match the cookie', () => {
    const token = csrf.issue('session-1');
    const other = csrf.issue('session-1');
    expect(csrf.verify(token, other, 'session-1')).toBe(false);
  });

  it('rejects a token issued for a different session', () => {
    const token = csrf.issue('session-1');
    expect(csrf.verify(token, token, 'session-2')).toBe(false);
  });

  it('rejects a forged or malformed token even when header and cookie match', () => {
    expect(csrf.verify('abc.def', 'abc.def', 'session-1')).toBe(false);
    expect(csrf.verify('no-separator', 'no-separator', 'session-1')).toBe(
      false,
    );
  });

  it('rejects tokens signed with another secret', () => {
    const token = serviceWithSecret('b'.repeat(40)).issue('session-1');
    expect(csrf.verify(token, token, 'session-1')).toBe(false);
  });
});
