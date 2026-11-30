import { DIAGRAM_THEMES } from './diagram';
import { MAX_DIAGRAM_BYTES } from './limits';
import {
  DIAGRAM_THEME_META,
  buildMermaidConfig,
  themeMeta,
} from './mermaid-config';

describe('diagram themes', () => {
  it('describes every theme the API accepts', () => {
    for (const theme of DIAGRAM_THEMES) {
      const meta = DIAGRAM_THEME_META[theme];
      expect(meta.id).toBe(theme);
      expect(meta.label).toBeTruthy();
      expect(meta.background).toMatch(/^#[0-9a-f]{6}$/);
      expect(meta.swatch).toHaveLength(3);
    }
    expect(Object.keys(DIAGRAM_THEME_META).sort()).toEqual(
      [...DIAGRAM_THEMES].sort(),
    );
  });

  it("builds Freagram's own themes on Mermaid's base theme", () => {
    for (const theme of [
      'tidewater',
      'blueprint',
      'ember',
      'graphite',
    ] as const) {
      const meta = themeMeta(theme);
      expect(meta.mermaidTheme).toBe('base');
      expect(meta.themeVariables?.['darkMode']).toBe(meta.dark);
      expect(meta.themeVariables?.['background']).toBe(meta.background);
    }
  });

  it('falls back to the default theme for an unknown id', () => {
    expect(themeMeta('nope' as never).id).toBe('default');
  });
});

describe('buildMermaidConfig', () => {
  it('always renders in strict mode without auto-start or error graphics', () => {
    for (const theme of DIAGRAM_THEMES) {
      const config = buildMermaidConfig({ theme, layout: 'dagre' });
      expect(config).toMatchObject({
        securityLevel: 'strict',
        startOnLoad: false,
        suppressErrorRendering: true,
        maxTextSize: MAX_DIAGRAM_BYTES,
      });
    }
  });

  it('passes the layout and theme through', () => {
    expect(
      buildMermaidConfig({ theme: 'forest', layout: 'elk' }),
    ).toMatchObject({
      theme: 'forest',
      layout: 'elk',
      darkMode: false,
    });
    const blueprint = buildMermaidConfig({
      theme: 'blueprint',
      layout: 'dagre',
    });
    expect(blueprint).toMatchObject({
      theme: 'base',
      layout: 'dagre',
      darkMode: true,
    });
    expect(
      (blueprint['themeVariables'] as Record<string, unknown>)[
        'primaryBorderColor'
      ],
    ).toBe('#5cc8ff');
  });

  it('uses the same font for every theme', () => {
    const config = buildMermaidConfig({ theme: 'default', layout: 'elk' });
    expect(config['fontFamily']).toContain('Plus Jakarta Sans');
    expect(
      (config['themeVariables'] as Record<string, unknown>)['fontFamily'],
    ).toBe(config['fontFamily']);
  });
});
