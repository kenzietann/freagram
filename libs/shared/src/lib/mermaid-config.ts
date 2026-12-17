import type { DiagramLayout, DiagramTheme } from './diagram';
import type { DiagramKind } from './diagram-type';
import { MAX_DIAGRAM_BYTES } from './limits';

/** What the UI and the renderer need to know about a diagram theme. */
export interface DiagramThemeMeta {
  id: DiagramTheme;
  label: string;
  /** Dark themes are drawn on a dark surface (canvas and solid exports). */
  dark: boolean;
  /** Surface colour the theme is designed for. */
  background: string;
  /** The Mermaid theme to select. */
  mermaidTheme: string;
  /** Overrides on top of Mermaid's `base` theme (Freagram's own themes). */
  themeVariables?: Readonly<Record<string, string | boolean>>;
  /** Node fill, node border and line colour, for the theme picker. */
  swatch: readonly [fill: string, border: string, line: string];
}

const LIGHT = '#ffffff';

export const DIAGRAM_THEME_META: Readonly<
  Record<DiagramTheme, DiagramThemeMeta>
> = {
  // --- Built into Mermaid ---------------------------------------------------
  // What a diagram looks like unless something else is chosen: white boxes
  // with a dark outline and dark lines, the easiest to read. (Mermaid's
  // "redux"; Mermaid's own default, lavender, is "Classic" below.)
  default: {
    id: 'default',
    label: 'Default',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'redux',
    swatch: ['#ffffff', '#28253d', '#28253d'],
  },
  classic: {
    id: 'classic',
    label: 'Classic',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'default',
    swatch: ['#ececff', '#9370db', '#333333'],
  },
  neutral: {
    id: 'neutral',
    label: 'Neutral',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'neutral',
    swatch: ['#eeeeee', '#999999', '#666666'],
  },
  dark: {
    id: 'dark',
    label: 'Dark',
    dark: true,
    background: '#1b1b1f',
    mermaidTheme: 'dark',
    swatch: ['#1f2020', '#cccccc', '#d3d3d3'],
  },
  forest: {
    id: 'forest',
    label: 'Forest',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'forest',
    swatch: ['#cde498', '#13540c', '#008000'],
  },
  neo: {
    id: 'neo',
    label: 'Neo',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'neo',
    swatch: ['#ffffff', '#000000', '#000000'],
  },
  'neo-dark': {
    id: 'neo-dark',
    label: 'Neo dark',
    dark: true,
    background: '#1b1b1f',
    mermaidTheme: 'neo-dark',
    swatch: ['#1f2020', '#ffffff', '#ffffff'],
  },
  redux: {
    id: 'redux',
    label: 'Redux',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'redux',
    swatch: ['#ffffff', '#28253d', '#28253d'],
  },
  'redux-dark': {
    id: 'redux-dark',
    label: 'Redux dark',
    dark: true,
    background: '#1b1b1f',
    mermaidTheme: 'redux-dark',
    swatch: ['#1f1f24', '#ffffff', '#ffffff'],
  },
  'redux-color': {
    id: 'redux-color',
    label: 'Redux colour',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'redux-color',
    swatch: ['#f1ecff', '#7c5cff', '#28253d'],
  },
  'redux-dark-color': {
    id: 'redux-dark-color',
    label: 'Redux dark colour',
    dark: true,
    background: '#1b1b1f',
    mermaidTheme: 'redux-dark-color',
    swatch: ['#2a2540', '#a48dff', '#ffffff'],
  },

  // --- Freagram's own (Mermaid `base` + variables) ---------------------------
  tidewater: {
    id: 'tidewater',
    label: 'Tidewater',
    dark: false,
    background: LIGHT,
    mermaidTheme: 'base',
    themeVariables: {
      darkMode: false,
      background: LIGHT,
      // Edge labels sit on the theme's own surface colour.
      edgeLabelBackground: LIGHT,
      primaryColor: '#d7f2ee',
      primaryTextColor: '#0e1f1f',
      primaryBorderColor: '#0f766e',
      lineColor: '#465a5a',
      secondaryColor: '#ffedd5',
      secondaryBorderColor: '#c2410c',
      secondaryTextColor: '#3b1d0f',
      tertiaryColor: '#edf1f1',
      tertiaryBorderColor: '#a9b7b7',
      tertiaryTextColor: '#0e1f1f',
      noteBkgColor: '#fef0c7',
      noteBorderColor: '#a15c07',
      noteTextColor: '#0e1f1f',
    },
    swatch: ['#d7f2ee', '#0f766e', '#465a5a'],
  },
  // The light counterpart of Blueprint: ultramarine ink on drafting film.
  blueline: {
    id: 'blueline',
    label: 'Blueline',
    dark: false,
    background: '#f8fafe',
    mermaidTheme: 'base',
    themeVariables: {
      darkMode: false,
      background: '#f8fafe',
      // Edge labels sit on the theme's own surface colour.
      edgeLabelBackground: '#f8fafe',
      primaryColor: '#ffffff',
      primaryTextColor: '#0c1440',
      primaryBorderColor: '#1e33cc',
      lineColor: '#1e33cc',
      secondaryColor: '#fff2bf',
      secondaryBorderColor: '#7a5200',
      secondaryTextColor: '#0c1440',
      tertiaryColor: '#eef1f9',
      tertiaryBorderColor: '#7885c2',
      tertiaryTextColor: '#0c1440',
      noteBkgColor: '#fff2bf',
      noteBorderColor: '#7a5200',
      noteTextColor: '#0c1440',
      // One ink: Mermaid otherwise runs the outline of a shape from the
      // primary to the secondary border colour, and puts a shadow under it.
      gradientStart: '#1e33cc',
      gradientStop: '#1e33cc',
      dropShadow: 'none',
    },
    swatch: ['#ffffff', '#1e33cc', '#1e33cc'],
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    dark: true,
    background: '#0b1b33',
    mermaidTheme: 'base',
    themeVariables: {
      darkMode: true,
      background: '#0b1b33',
      // Edge labels sit on the theme's own surface colour.
      edgeLabelBackground: '#0b1b33',
      primaryColor: '#12305a',
      primaryTextColor: '#e6f0ff',
      primaryBorderColor: '#5cc8ff',
      lineColor: '#8fd3ff',
      secondaryColor: '#1a3f73',
      secondaryBorderColor: '#5cc8ff',
      secondaryTextColor: '#e6f0ff',
      tertiaryColor: '#0f2647',
      tertiaryBorderColor: '#3d6ea8',
      tertiaryTextColor: '#e6f0ff',
      noteBkgColor: '#1a3f73',
      noteBorderColor: '#8fd3ff',
      noteTextColor: '#e6f0ff',
    },
    swatch: ['#12305a', '#5cc8ff', '#8fd3ff'],
  },
  ember: {
    id: 'ember',
    label: 'Ember',
    dark: false,
    background: '#fffaf5',
    mermaidTheme: 'base',
    themeVariables: {
      darkMode: false,
      background: '#fffaf5',
      // Edge labels sit on the theme's own surface colour.
      edgeLabelBackground: '#fffaf5',
      primaryColor: '#ffe8d6',
      primaryTextColor: '#3b1d0f',
      primaryBorderColor: '#c2410c',
      lineColor: '#7c4a2d',
      secondaryColor: '#fde68a',
      secondaryBorderColor: '#a15c07',
      secondaryTextColor: '#3b1d0f',
      tertiaryColor: '#fff1e6',
      tertiaryBorderColor: '#e0a37e',
      tertiaryTextColor: '#3b1d0f',
      noteBkgColor: '#fde68a',
      noteBorderColor: '#a15c07',
      noteTextColor: '#3b1d0f',
    },
    swatch: ['#ffe8d6', '#c2410c', '#7c4a2d'],
  },
  graphite: {
    id: 'graphite',
    label: 'Graphite',
    dark: true,
    background: '#17191c',
    mermaidTheme: 'base',
    themeVariables: {
      darkMode: true,
      background: '#17191c',
      // Edge labels sit on the theme's own surface colour.
      edgeLabelBackground: '#17191c',
      primaryColor: '#2a2e33',
      primaryTextColor: '#f1f3f5',
      primaryBorderColor: '#8b949e',
      lineColor: '#adb5bd',
      secondaryColor: '#343a40',
      secondaryBorderColor: '#8b949e',
      secondaryTextColor: '#f1f3f5',
      tertiaryColor: '#212529',
      tertiaryBorderColor: '#495057',
      tertiaryTextColor: '#f1f3f5',
      noteBkgColor: '#343a40',
      noteBorderColor: '#adb5bd',
      noteTextColor: '#f1f3f5',
    },
    swatch: ['#2a2e33', '#8b949e', '#adb5bd'],
  },
};

export function themeMeta(theme: DiagramTheme): DiagramThemeMeta {
  return DIAGRAM_THEME_META[theme] ?? DIAGRAM_THEME_META.default;
}

/** The dark theme each light theme is drawn as on a dark page, and back. */
const DARK_TWIN: Partial<Record<DiagramTheme, DiagramTheme>> = {
  default: 'redux-dark',
  classic: 'dark',
  neutral: 'dark',
  forest: 'dark',
  neo: 'neo-dark',
  redux: 'redux-dark',
  'redux-color': 'redux-dark-color',
  tidewater: 'blueprint',
  blueline: 'blueprint',
  ember: 'graphite',
};
const LIGHT_TWIN: Partial<Record<DiagramTheme, DiagramTheme>> = {
  dark: 'classic',
  'neo-dark': 'neo',
  'redux-dark': 'default',
  'redux-dark-color': 'redux-color',
  blueprint: 'blueline',
  graphite: 'neutral',
};

/**
 * The theme a diagram is shown in on a light or a dark page: its own when it
 * already suits the page, otherwise its twin. So the canvas always matches
 * the rest of the app.
 */
export function themeForMode(theme: DiagramTheme, dark: boolean): DiagramTheme {
  if (themeMeta(theme).dark === dark) return theme;
  return (
    (dark ? DARK_TWIN[theme] : LIGHT_TWIN[theme]) ?? (dark ? 'dark' : 'default')
  );
}

/** Font stack used for diagram text, in the browser and in the renderer. */
export const DIAGRAM_FONT_FAMILY =
  '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Diagrams larger than this many edges are refused by Mermaid; raised from
 * its default of 500 because Freagram places no product limit on size.
 */
export const MAX_DIAGRAM_EDGES = 10_000;

/**
 * Diagram families drawn as a node-and-edge graph that either engine can lay
 * out. Every other family has a layout of its own (a mindmap radiates, a
 * sequence diagram is a timeline…); forcing Dagre or ELK on those breaks
 * them, so the setting is simply not applied there.
 */
const LAYOUT_CHOICE_KINDS: ReadonlySet<DiagramKind> = new Set<DiagramKind>([
  'flowchart',
  'class',
  'state',
  'er',
  'requirement',
  'usecase',
]);

export function supportsLayoutChoice(kind: DiagramKind): boolean {
  return LAYOUT_CHOICE_KINDS.has(kind);
}

/** How a diagram is styled: stored with the diagram, chosen in the toolbar. */
export interface DiagramStyle {
  theme: DiagramTheme;
  layout: DiagramLayout;
}

export interface MermaidRenderOptions extends DiagramStyle {
  /** The family of the diagram being rendered (see detectDiagramKind). */
  kind: DiagramKind;
  fontFamily?: string;
  /**
   * Draw labels as embedded HTML (Mermaid's default, best on screen) or as
   * plain SVG text (portable: also understood by design and office tools).
   */
  htmlLabels?: boolean;
}

/**
 * The Mermaid configuration for rendering a diagram — identical in the web
 * app and in the server-side renderer, so both produce the same picture.
 *
 * `securityLevel: 'strict'` is non-negotiable: it makes Mermaid encode HTML
 * in labels and disables click handlers. Mermaid treats it (and the size
 * limits) as "secure" keys, so diagram source cannot override them.
 */
/**
 * What every theme is drawn with on top of its own colours:
 *
 * - The label of a line sits on a small chip, so that it reads as belonging
 *   to its line, on any surface (a tinted group, the canvas). The chip is a
 *   veil, not a colour of its own; the line stops short of it (see
 *   diagram-render's clearLabels), as it does of the title of a group.
 * - Lines are 2px, whatever the theme draws them with: a 1px line is lost
 *   over a long run, and gone when zoomed out.
 * - What is written in boxes and as the title of a group is a little
 *   heavier than body text, so that it holds up when the diagram is small.
 * - In the default look, groups are tinted (see GROUP_TINTS).
 */
/**
 * Tints for the groups of the default look, one after the other, so that a
 * diagram of several groups is told apart by colour at a glance: a pale
 * fill and a soft outline of the same hue. (A colour given to a group in
 * the code — `style Web fill:…` — is written on the group itself and wins.)
 */
const GROUP_TINTS: ReadonlyArray<readonly [light: string, line: string]> = [
  ['#eff6ff', '#93c5fd'],
  ['#ecfdf5', '#6ee7b7'],
  ['#f5f3ff', '#c4b5fd'],
  ['#fef2f2', '#fca5a5'],
  ['#fefce8', '#fde047'],
];
const GROUP_TINTS_DARK: ReadonlyArray<readonly [string, string]> = [
  ['rgba(96, 165, 250, 0.10)', 'rgba(96, 165, 250, 0.55)'],
  ['rgba(52, 211, 153, 0.10)', 'rgba(52, 211, 153, 0.55)'],
  ['rgba(167, 139, 250, 0.10)', 'rgba(167, 139, 250, 0.55)'],
  ['rgba(248, 113, 113, 0.10)', 'rgba(248, 113, 113, 0.55)'],
  ['rgba(250, 204, 21, 0.10)', 'rgba(250, 204, 21, 0.50)'],
];

function groupTints(dark: boolean): string[] {
  const tints = dark ? GROUP_TINTS_DARK : GROUP_TINTS;
  const count = tints.length;
  const rules: string[] = [];
  // Groups inside a group start further along, so that a group and the one
  // around it do not get the same tint.
  ['.cluster', '.root .root .cluster', '.root .root .root .cluster'].forEach(
    (selector, depth) => {
      tints.forEach((_, position) => {
        const [fill, line] = tints[(position + depth * 2) % count];
        rules.push(
          `${selector}:nth-of-type(${count}n+${position + 1}) > rect { fill: ${fill}; stroke: ${line}; stroke-width: 1.5px; }`,
        );
      });
    },
  );
  return rules;
}

function themeCss(meta: DiagramThemeMeta): string {
  const chip = meta.dark
    ? 'rgba(255, 255, 255, 0.16)'
    : 'rgba(96, 102, 128, 0.18)';
  const tinted = meta.mermaidTheme.startsWith('redux');
  return [
    '.edgeLabel, .labelBkg, .cluster-label p { background-color: transparent !important; }',
    '.edgeLabel foreignObject { overflow: visible; }',
    `.edgeLabel p:not(:empty) { background-color: ${chip} !important; box-shadow: 0 0 0 3px ${chip}; border-radius: 2px; }`,
    `.edgeLabel rect, .edgeLabel .background { fill: ${chip} !important; opacity: 1 !important; }`,
    '.edge-thickness-normal { stroke-width: 2px !important; }',
    '.nodeLabel, .node .label, .node text, .cluster-label, .cluster-label text { font-weight: 500; }',
    ...(tinted ? groupTints(meta.dark) : []),
  ].join('\n');
}

/** Wide enough for the dates of a few months to stand side by side. */
const GANTT_WIDTH = 1100;

export function buildMermaidConfig(
  options: MermaidRenderOptions,
): Record<string, unknown> {
  const meta = themeMeta(options.theme);
  const fontFamily = options.fontFamily ?? DIAGRAM_FONT_FAMILY;
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    // Never draw Mermaid's own "syntax error" graphic into the page; errors
    // are reported through the API and shown by our UI.
    suppressErrorRendering: true,
    maxTextSize: MAX_DIAGRAM_BYTES,
    maxEdges: MAX_DIAGRAM_EDGES,
    theme: meta.mermaidTheme,
    darkMode: meta.dark,
    ...(supportsLayoutChoice(options.kind) && { layout: options.layout }),
    fontFamily,
    themeVariables: {
      // The label of an edge lies on the surface the diagram is drawn on,
      // not on a chip of its own: also in Mermaid's own themes.
      edgeLabelBackground: meta.background,
      ...(meta.themeVariables ?? {}),
      // No shadow under nodes, in any theme. Mermaid's default is a CSS
      // drop-shadow on every node: on a dark surface it shows as a grey
      // halo, and zooming makes the browser redraw each filtered node at
      // every step, which makes the whole page flicker on a large diagram.
      dropShadow: 'none',
      fontFamily,
    },
    themeCSS: themeCss(meta),
    // A Gantt chart is as wide as the element it is drawn into, which here
    // is a narrow one off screen: without a width of its own its dates are
    // written on top of each other.
    gantt: { useWidth: GANTT_WIDTH },
    ...(options.htmlLabels === false && {
      htmlLabels: false,
      flowchart: { htmlLabels: false },
    }),
  };
}
