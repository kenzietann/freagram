import {
  canonicalResource,
  matchesRedirectUri,
  redirectUriProblem,
} from './redirect-uris';
import {
  isMetadataDocumentUrl,
  isPrivateAddress,
} from './client-metadata.fetcher';
import { parseScopes } from './oauth.service';

describe('redirect URIs', () => {
  it.each([
    'https://claude.ai/api/mcp/auth_callback',
    'https://chatgpt.com/connector_platform_oauth_redirect',
    'http://localhost:3118/callback',
    'http://127.0.0.1/callback',
    'http://[::1]:8080/cb',
  ])('accepts %s', (uri) => {
    expect(redirectUriProblem(uri)).toBeNull();
  });

  it.each([
    'http://example.com/callback',
    'cursor://anysphere.cursor/callback',
    'javascript:alert(1)',
    'https://example.com/cb#x',
    'https://user:pass@example.com/cb',
    '/relative',
    '',
  ])('refuses %s', (uri) => {
    expect(redirectUriProblem(uri)).not.toBeNull();
  });

  it('matches exactly, except the port of a loopback address', () => {
    const registered = [
      'https://claude.ai/api/mcp/auth_callback',
      'http://localhost/callback',
    ];
    expect(
      matchesRedirectUri('https://claude.ai/api/mcp/auth_callback', registered),
    ).toBe(true);
    expect(
      matchesRedirectUri(
        'https://claude.ai/api/mcp/auth_callback/',
        registered,
      ),
    ).toBe(false);
    expect(
      matchesRedirectUri(
        'https://claude.ai:8443/api/mcp/auth_callback',
        registered,
      ),
    ).toBe(false);
    expect(
      matchesRedirectUri('http://localhost:51234/callback', registered),
    ).toBe(true);
    expect(matchesRedirectUri('http://localhost:51234/other', registered)).toBe(
      false,
    );
    expect(
      matchesRedirectUri('http://127.0.0.1:51234/callback', registered),
    ).toBe(false);
  });

  it('compares resources in canonical form', () => {
    expect(canonicalResource('HTTPS://Freagram.App/mcp/')).toBe(
      'https://freagram.app/mcp',
    );
    expect(canonicalResource('https://freagram.app:443/mcp')).toBe(
      'https://freagram.app/mcp',
    );
    expect(canonicalResource('not a url')).toBeNull();
  });
});

describe('client metadata documents', () => {
  it('are https URLs with a path', () => {
    expect(isMetadataDocumentUrl('https://chatgpt.com/oauth/client.json')).toBe(
      true,
    );
    expect(isMetadataDocumentUrl('https://chatgpt.com/')).toBe(false);
    expect(isMetadataDocumentUrl('http://chatgpt.com/client.json')).toBe(false);
    expect(isMetadataDocumentUrl('fgc_abc')).toBe(false);
  });

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    'not-an-ip',
  ])('are never fetched from %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['8.8.8.8', '160.79.104.10', '2606:4700::1111'])(
    'may be fetched from %s',
    (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    },
  );
});

describe('scopes', () => {
  it('defaults to read and write, ignores unknown ones, and always reads', () => {
    expect(parseScopes(undefined)).toEqual(['diagrams:read', 'diagrams:write']);
    expect(parseScopes('openid offline_access')).toEqual([
      'diagrams:read',
      'diagrams:write',
    ]);
    expect(parseScopes('diagrams:share')).toEqual([
      'diagrams:read',
      'diagrams:share',
    ]);
    expect(parseScopes('diagrams:read')).toEqual(['diagrams:read']);
  });
});
