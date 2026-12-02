import { clearedDiagramCode } from './clear-diagram';

describe('clearedDiagramCode', () => {
  it('keeps only the diagram type', () => {
    expect(
      clearedDiagramCode(
        'flowchart TD\n  A[Start] --> B\n%% freagram:layout {"nodes":{"A":[1,2]}}\n',
      ),
    ).toBe('flowchart TD\n');
  });

  it('keeps front matter and directives', () => {
    const code =
      '---\ntitle: Plan\n---\n%%{init: {"theme":"dark"}}%%\n%% a note\nsequenceDiagram\n  A->>B: hi\n';
    expect(clearedDiagramCode(code)).toBe(
      '---\ntitle: Plan\n---\n%%{init: {"theme":"dark"}}%%\nsequenceDiagram\n',
    );
  });

  it('drops content written on the type line', () => {
    expect(clearedDiagramCode('graph LR; A-->B')).toBe('graph LR\n');
  });

  it('leaves nothing of nothing', () => {
    expect(clearedDiagramCode('  \n')).toBe('');
  });
});
