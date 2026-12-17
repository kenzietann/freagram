import { DIAGRAM_THEMES } from './diagram';
import { MAX_DIAGRAM_BYTES } from './limits';
import {
  DIAGRAM_THEME_META,
  buildMermaidConfig,
  supportsLayoutChoice,
  themeForMode,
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
      'blueline',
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
      const config = buildMermaidConfig({
        theme,
        layout: 'dagre',
        kind: 'flowchart',
      });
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
      buildMermaidConfig({ theme: 'forest', layout: 'elk', kind: 'flowchart' }),
    ).toMatchObject({
      theme: 'forest',
      layout: 'elk',
      darkMode: false,
    });
    const blueprint = buildMermaidConfig({
      theme: 'blueprint',
      layout: 'dagre',
      kind: 'class',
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

  it('applies the layout engine only to graph-like diagrams', () => {
    for (const kind of [
      'flowchart',
      'class',
      'state',
      'er',
      'requirement',
    ] as const) {
      expect(supportsLayoutChoice(kind)).toBe(true);
      expect(
        buildMermaidConfig({ theme: 'default', layout: 'dagre', kind }),
      ).toHaveProperty('layout', 'dagre');
    }
    // A mindmap, a sequence diagram or a chart has a layout of its own;
    // Mermaid must be left to use it.
    for (const kind of [
      'mindmap',
      'sequence',
      'gantt',
      'pie',
      'swimlane',
      'unknown',
    ] as const) {
      expect(supportsLayoutChoice(kind)).toBe(false);
      expect(
        buildMermaidConfig({ theme: 'default', layout: 'elk', kind }),
      ).not.toHaveProperty('layout');
    }
  });

  it('puts the labels of edges on the surface of the theme, in every theme', () => {
    for (const theme of DIAGRAM_THEMES) {
      const config = buildMermaidConfig({
        theme,
        layout: 'elk',
        kind: 'flowchart',
      });
      expect(
        (config['themeVariables'] as Record<string, unknown>)[
          'edgeLabelBackground'
        ],
      ).toBe(DIAGRAM_THEME_META[theme].background);
    }
  });

  it('uses the same font for every theme', () => {
    const config = buildMermaidConfig({
      theme: 'default',
      layout: 'elk',
      kind: 'flowchart',
    });
    expect(config['fontFamily']).toContain('Plus Jakarta Sans');
    expect(
      (config['themeVariables'] as Record<string, unknown>)['fontFamily'],
    ).toBe(config['fontFamily']);
  });
});

describe('node shadows', () => {
  it('are off in every theme', () => {
    for (const theme of DIAGRAM_THEMES) {
      const config = buildMermaidConfig({
        theme,
        layout: 'elk',
        kind: 'flowchart',
      });
      expect(
        (config['themeVariables'] as Record<string, unknown>)['dropShadow'],
      ).toBe('none');
    }
  });
});

describe('what every diagram is drawn with', () => {
  it('draws the default look as white boxes with dark outlines, and keeps the old one as Classic', () => {
    expect(themeMeta('default').mermaidTheme).toBe('redux');
    expect(themeMeta('classic').mermaidTheme).toBe('default');
  });

  it('puts line labels on a chip, draws lines at 2px and gives Gantt charts room', () => {
    const light = buildMermaidConfig({
      kind: 'flowchart',
      theme: 'default',
      layout: 'elk',
    });
    const dark = buildMermaidConfig({
      kind: 'flowchart',
      theme: 'dark',
      layout: 'elk',
    });
    expect(light['themeCSS']).toContain(
      '.edge-thickness-normal { stroke-width: 2px',
    );
    expect(light['themeCSS']).toContain('.edgeLabel p:not(:empty)');
    expect(light['themeCSS']).not.toBe(dark['themeCSS']);
    expect(light['gantt']).toEqual({ useWidth: 1100 });
  });
});

describe('themeForMode', () => {
  it('keeps a theme that already suits the page', () => {
    expect(themeForMode('blueline', false)).toBe('blueline');
    expect(themeForMode('blueprint', true)).toBe('blueprint');
  });

  it('turns a theme into its twin on the other kind of page', () => {
    expect(themeForMode('blueline', true)).toBe('blueprint');
    expect(themeForMode('blueprint', false)).toBe('blueline');
    expect(themeForMode('default', true)).toBe('redux-dark');
    expect(themeForMode('redux-dark', false)).toBe('default');
    expect(themeForMode('classic', true)).toBe('dark');
    expect(themeForMode('dark', false)).toBe('classic');
    expect(themeForMode('neo-dark', false)).toBe('neo');
  });

  it('gives every theme a twin of the right kind', () => {
    for (const theme of DIAGRAM_THEMES) {
      expect(themeMeta(themeForMode(theme, true)).dark).toBe(true);
      expect(themeMeta(themeForMode(theme, false)).dark).toBe(false);
    }
  });
});
