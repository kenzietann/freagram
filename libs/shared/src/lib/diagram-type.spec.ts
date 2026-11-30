import {
  DIAGRAM_KINDS,
  DIAGRAM_KIND_LABELS,
  detectDiagramKind,
  locateDiagramHeader,
} from './diagram-type';

describe('detectDiagramKind', () => {
  it.each([
    ['flowchart TD\n  A --> B', 'flowchart'],
    ['graph LR\n  A --> B', 'flowchart'],
    ['flowchart-elk TD\n  A --> B', 'flowchart'],
    ['sequenceDiagram\n  A->>B: hi', 'sequence'],
    ['classDiagram\n  class A', 'class'],
    ['classDiagram-v2\n  class A', 'class'],
    ['stateDiagram-v2\n  [*] --> A', 'state'],
    ['erDiagram\n  A ||--o{ B : has', 'er'],
    ['gantt\n  title x', 'gantt'],
    ['pie title Pets\n  "Dogs" : 3', 'pie'],
    ['journey\n  title x', 'journey'],
    ['gitGraph\n  commit', 'gitGraph'],
    ['mindmap\n  root', 'mindmap'],
    ['timeline\n  title x', 'timeline'],
    ['quadrantChart\n  title x', 'quadrant'],
    ['requirementDiagram\n', 'requirement'],
    ['C4Context\n  title x', 'c4'],
    ['C4Deployment\n', 'c4'],
    ['sankey-beta\n', 'sankey'],
    ['xychart-beta\n', 'xychart'],
    ['block-beta\n', 'block'],
    ['packet\n0-15: "a"', 'packet'],
    ['architecture-beta\n', 'architecture'],
    ['kanban\n  todo[Todo]', 'kanban'],
    ['radar-beta\n', 'radar'],
    ['treemap-beta\n', 'treemap'],
    ['ishikawa-beta\n', 'ishikawa'],
    ['usecase-beta\n', 'usecase'],
    ['eventmodeling\n', 'eventmodeling'],
    ['venn-beta\n', 'venn'],
    ['treeView-beta\n', 'treeView'],
    ['wardley-beta\n', 'wardley'],
    ['cynefin-beta\n', 'cynefin'],
    ['railroad-ebnf-beta\n', 'railroad'],
    ['railroad-beta\n', 'railroad'],
    ['swimlane-beta LR\n', 'swimlane'],
  ])('%j -> %s', (code, expected) => {
    expect(detectDiagramKind(code)).toBe(expected);
  });

  it('skips front matter, directives, comments and blank lines', () => {
    const code = [
      '---',
      'title: Checkout',
      'config:',
      '  theme: forest',
      '---',
      '',
      '%%{init: {"flowchart": {"curve": "basis"}}}%%',
      '%% a comment that mentions sequenceDiagram',
      '   flowchart LR',
      '  A --> B',
    ].join('\n');
    expect(detectDiagramKind(code)).toBe('flowchart');
    expect(locateDiagramHeader(code).line).toBe('flowchart LR');
    expect(code.slice(locateDiagramHeader(code).offset)).toMatch(
      /^flowchart LR/,
    );
  });

  it('does not confuse keywords that share a prefix', () => {
    expect(detectDiagramKind('graphic novel')).toBe('unknown');
    expect(detectDiagramKind('piechart')).toBe('unknown');
    expect(detectDiagramKind('blockquote')).toBe('unknown');
  });

  it('returns unknown for empty, garbage or unterminated input', () => {
    expect(detectDiagramKind('')).toBe('unknown');
    expect(detectDiagramKind('   \n\n')).toBe('unknown');
    expect(detectDiagramKind('hello world')).toBe('unknown');
    expect(detectDiagramKind('%%{init: {')).toBe('unknown');
    expect(detectDiagramKind('---\ntitle: never closed')).toBe('unknown');
    expect(detectDiagramKind('%% only a comment')).toBe('unknown');
  });

  it('has a label for every kind', () => {
    for (const kind of DIAGRAM_KINDS) {
      expect(DIAGRAM_KIND_LABELS[kind]).toBeTruthy();
    }
  });
});
