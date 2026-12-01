import {
  getFlowchartDirection,
  setFlowchartDirection,
} from './flowchart-direction';

describe('getFlowchartDirection', () => {
  it.each([
    ['flowchart TD\n  A --> B', 'TB'],
    ['flowchart TB\n  A --> B', 'TB'],
    ['graph LR\n  A --> B', 'LR'],
    ['flowchart RL;\n  A --> B', 'RL'],
    ['flowchart-elk BT\n  A --> B', 'BT'],
    ['flowchart\n  A --> B', 'TB'],
    ['%% c\n---\ntitle: x\n---\n', null],
    ['sequenceDiagram\n  A->>B: hi', null],
    ['', null],
  ])('%j -> %s', (code, expected) => {
    expect(getFlowchartDirection(code)).toBe(expected);
  });

  it('looks past front matter and comments', () => {
    const code = '---\ntitle: x\n---\n%% note\n  flowchart LR\n  A --> B';
    expect(getFlowchartDirection(code)).toBe('LR');
  });
});

describe('setFlowchartDirection', () => {
  it('replaces only the direction keyword', () => {
    expect(setFlowchartDirection('flowchart TD\n  A --> B\n', 'LR')).toBe(
      'flowchart LR\n  A --> B\n',
    );
    expect(setFlowchartDirection('graph LR;\n  A --> B', 'BT')).toBe(
      'graph BT;\n  A --> B',
    );
  });

  it('adds a direction when the header has none', () => {
    expect(setFlowchartDirection('flowchart\n  A --> B', 'RL')).toBe(
      'flowchart RL\n  A --> B',
    );
  });

  it('preserves comments, front matter, indentation and spacing', () => {
    const before =
      '---\ntitle: Checkout\n---\n%% keep me\n   flowchart    TD\n    A[TD is a label] --> B\n';
    const after = setFlowchartDirection(before, 'LR');
    expect(after).toBe(
      '---\ntitle: Checkout\n---\n%% keep me\n   flowchart    LR\n    A[TD is a label] --> B\n',
    );
  });

  it('never touches a direction that only appears inside the diagram', () => {
    const code =
      'flowchart LR\n  subgraph one\n    direction TB\n    A --> B\n  end\n';
    expect(setFlowchartDirection(code, 'RL')).toBe(
      'flowchart RL\n  subgraph one\n    direction TB\n    A --> B\n  end\n',
    );
  });

  it('leaves other diagram types alone', () => {
    const code = 'sequenceDiagram\n  A->>B: flowchart TD';
    expect(setFlowchartDirection(code, 'LR')).toBe(code);
    expect(setFlowchartDirection('', 'LR')).toBe('');
  });

  it('is idempotent', () => {
    const once = setFlowchartDirection('flowchart TD\nA-->B', 'BT');
    expect(setFlowchartDirection(once, 'BT')).toBe(once);
  });
});
