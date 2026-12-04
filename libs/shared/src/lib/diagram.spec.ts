import { partCountOf } from './diagram';

describe('partCountOf', () => {
  it('counts the groups a flowchart opens', () => {
    const code = [
      'flowchart LR',
      '  subgraph a [A]',
      '    subgraph b',
      '      x',
      '    end',
      '  end',
      'subgraph c',
      '  y',
      'end',
    ].join('\n');
    expect(partCountOf('flowchart', code)).toBe(3);
  });

  it('counts nothing that only looks like a group', () => {
    const code =
      'flowchart LR\n  subgraphs --> x\n  %% subgraph old\n  a["subgraph"]\n';
    expect(partCountOf('flowchart', code)).toBe(0);
  });

  it('is 0 for other kinds of diagram', () => {
    expect(partCountOf('sequence', 'subgraph a\nend\n')).toBe(0);
  });
});
