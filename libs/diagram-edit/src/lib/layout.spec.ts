import { EMPTY_LAYOUT, isEmptyLayout, readLayout, writeLayout } from './layout';

const code = 'flowchart TD\n  a --> b\n';

describe('the layout line', () => {
  it('is read back as it was written, rounded', () => {
    const written = writeLayout(code, {
      nodes: { a: [10.4, -20.6] },
      edges: { L_a_b_0: [0, 30] },
    });
    expect(written).toBe(
      'flowchart TD\n  a --> b\n%% freagram:layout {"nodes":{"a":[10,-21]},"edges":{"L_a_b_0":[0,30]}}\n',
    );
    expect(readLayout(written)).toEqual({
      nodes: { a: [10, -21] },
      edges: { L_a_b_0: [0, 30] },
    });
  });

  it('is replaced where it is, and goes when nothing is moved', () => {
    const once = writeLayout(
      'flowchart TD\n%% freagram:layout {"nodes":{"a":[1,1]}}\n  a --> b',
      {
        nodes: { b: [5, 5] },
        edges: {},
      },
    );
    expect(once).toBe(
      'flowchart TD\n%% freagram:layout {"nodes":{"b":[5,5]}}\n  a --> b',
    );
    expect(writeLayout(once, { nodes: { b: [0, 0] }, edges: {} })).toBe(
      'flowchart TD\n  a --> b',
    );
  });

  it('means nothing when it is missing, broken or absurd', () => {
    expect(readLayout(code)).toBe(EMPTY_LAYOUT);
    expect(readLayout(`${code}%% freagram:layout {nope`)).toBe(EMPTY_LAYOUT);
    const odd = readLayout(
      `${code}%% freagram:layout {"nodes":{"a":[1e9,0],"b":["1",2],"c":[1,2,3],"d":[3,4]}}`,
    );
    expect(odd.nodes).toEqual({ d: [3, 4] });
    expect(isEmptyLayout(readLayout(`${code}%% freagram:layout []`))).toBe(
      true,
    );
  });
});
