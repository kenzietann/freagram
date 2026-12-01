import { KEY_PLACEHOLDER, clientSetups } from './snippets';

const URL = 'https://freagram.example.com/mcp';
const KEY = `fgAb12Cd34Ef_${'s'.repeat(43)}`;

describe('clientSetups', () => {
  const setups = clientSetups(URL, KEY);
  const of = (id: string) => {
    const found = setups.find((setup) => setup.id === id);
    if (!found) throw new Error(`no setup for ${id}`);
    return found;
  };

  it('covers the common clients, Claude Code first', () => {
    expect(setups.map((setup) => setup.label)).toEqual([
      'Claude Code',
      'Cursor',
      'VS Code',
      'Claude Desktop',
      'Other clients',
    ]);
  });

  it('gives the exact Claude Code command', () => {
    expect(of('claude-code').snippet).toBe(
      `claude mcp add --transport http freagram ${URL} --header "Authorization: Bearer ${KEY}"`,
    );
  });

  it('gives Cursor a remote server with the key in a header', () => {
    expect(of('cursor').file).toBe('~/.cursor/mcp.json');
    expect(JSON.parse(of('cursor').snippet)).toEqual({
      mcpServers: {
        freagram: { url: URL, headers: { Authorization: `Bearer ${KEY}` } },
      },
    });
  });

  it('keeps the key out of the VS Code file', () => {
    const config = JSON.parse(of('vscode').snippet);
    expect(of('vscode').file).toBe('.vscode/mcp.json');
    expect(config.servers.freagram).toEqual({
      type: 'http',
      url: URL,
      headers: { Authorization: 'Bearer ${input:freagram-key}' },
    });
    expect(config.inputs).toEqual([
      expect.objectContaining({ id: 'freagram-key', password: true }),
    ]);
    // This file is usually committed: the key must never be written into it.
    expect(of('vscode').snippet).not.toContain(KEY);
  });

  it('bridges Claude Desktop through mcp-remote, key in the environment', () => {
    const { freagram } = JSON.parse(of('claude-desktop').snippet).mcpServers;
    expect(freagram.command).toBe('npx');
    // No space inside the argument: some launchers split arguments on spaces.
    expect(freagram.args).toEqual([
      '-y',
      'mcp-remote',
      URL,
      '--header',
      'Authorization:${AUTH_HEADER}',
    ]);
    expect(freagram.env).toEqual({ AUTH_HEADER: `Bearer ${KEY}` });
  });

  it('shows how to check the connection by hand', () => {
    const { snippet } = of('other');
    expect(snippet).toContain(`curl -s ${URL}`);
    expect(snippet).toContain(`-H "Authorization: Bearer ${KEY}"`);
    expect(snippet).toContain('"method":"tools/list"');
  });

  it('produces valid JSON wherever it says JSON', () => {
    for (const setup of setups.filter((item) => item.language === 'json')) {
      expect(() => JSON.parse(setup.snippet)).not.toThrow();
    }
  });

  it('uses a recognisable placeholder until there is a key', () => {
    const blank = clientSetups(URL, KEY_PLACEHOLDER);
    expect(blank[0].snippet).toContain('Bearer YOUR_API_KEY');
  });
});
