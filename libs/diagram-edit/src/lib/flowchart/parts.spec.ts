import { type FlowModel, parseFlowchart } from './parse';
import { OUTSIDE_CLASS, flowParts, partCode } from './parts';

function read(code: string): FlowModel {
  const model = parseFlowchart(code);
  if (!model) throw new Error('not a flowchart');
  return model;
}

const INFRA = `flowchart LR
  user([User]) --> cdn
  subgraph edge [Edge]
    cdn[CDN] --> lb[Load balancer]
  end
  subgraph app [App]
    direction TB
    subgraph api [API]
      a1[Auth] --> a2[Orders]
    end
    worker[Worker]
  end
  subgraph data [Data]
    db[(Postgres)]
  end
  lb e1@==> a1
  a2 -.-> db
  worker --> db
  a2 --> worker
  classDef hot fill:#f96
  class a1,a2 hot
  class cdn,a1 hot
  style db fill:#ccc
  click a1 "https://example.com"
`;

describe('flowParts', () => {
  it('finds the groups as a tree, depth first', () => {
    const { parts } = flowParts(read(INFRA));
    expect(
      parts.map((part) => [part.id, part.title, part.parent, part.depth]),
    ).toEqual([
      ['edge', 'Edge', null, 0],
      ['app', 'App', null, 0],
      ['api', 'API', 'app', 1],
      ['data', 'Data', null, 0],
    ]);
    expect(parts[1].children).toEqual(['api']);
  });

  it('lists every node in a part, the ones in parts inside it too', () => {
    const all = flowParts(read(INFRA));
    expect(all.get('app')?.nodes.sort()).toEqual(['a1', 'a2', 'worker']);
    expect(all.get('api')?.nodes.sort()).toEqual(['a1', 'a2']);
    expect(all.get('nope')).toBeNull();
  });

  it('knows what is in what', () => {
    const all = flowParts(read(INFRA));
    expect(all.contains('app', 'a1')).toBe(true);
    expect(all.contains('app', 'api')).toBe(true);
    expect(all.contains('app', 'app')).toBe(true);
    expect(all.contains('api', 'worker')).toBe(false);
    expect(all.partOf('a1')).toBe('api');
    expect(all.partOf('worker')).toBe('app');
    expect(all.partOf('api')).toBe('api');
    expect(all.partOf('user')).toBeNull();
  });

  it('counts the lines that leave a part', () => {
    const all = flowParts(read(INFRA));
    // lb → a1, a2 → db, worker → db
    expect(all.get('app')?.outside).toBe(3);
    // lb → a1, a2 → db, a2 → worker
    expect(all.get('api')?.outside).toBe(3);
    expect(all.get('edge')?.outside).toBe(2);
  });

  it('skips groups that end up empty, which Mermaid does not draw', () => {
    const all = flowParts(read('flowchart TD\n  subgraph empty\n  end\n  A\n'));
    expect(all.parts).toEqual([]);
  });

  it('has no parts in a flowchart without groups', () => {
    expect(flowParts(read('flowchart TD\n  A --> B\n')).parts).toEqual([]);
  });
});

describe('partCode', () => {
  it('is null for a part that is not there', () => {
    expect(partCode(read(INFRA), 'nope')).toBeNull();
  });

  it('draws one part with what it joins outside as outlines', () => {
    const code = partCode(read(INFRA), 'app');
    expect(code).not.toBeNull();
    const model = read(code as string);
    expect([...model.nodes.keys()].sort()).toEqual(
      ['a1', 'a2', 'db', 'lb', 'worker'].sort(),
    );
    expect(model.subgraphs.map((each) => each.id)).toEqual(['app', 'api']);
    expect(model.edges.map((edge) => `${edge.from}-${edge.to}`).sort()).toEqual(
      ['a1-a2', 'a2-db', 'a2-worker', 'lb-a1', 'worker-db'].sort(),
    );
    // Outlines keep the label of what they stand for.
    expect(model.nodes.get('db')?.text).toBe('Postgres');
    expect(model.nodes.get('lb')?.text).toBe('Load balancer');
    expect(code).toContain(`:::${OUTSIDE_CLASS}`);
    expect(code).toContain(`classDef ${OUTSIDE_CLASS}`);
  });

  it('keeps how lines are drawn, without their ids', () => {
    const code = partCode(read(INFRA), 'app') as string;
    expect(code).toContain('lb ==> a1');
    expect(code).toContain('a2 -.-> db');
    expect(code).not.toContain('e1@');
  });

  it('keeps the direction of the part and its styles that still apply', () => {
    const code = partCode(read(INFRA), 'app') as string;
    expect(code).toContain('direction TB');
    expect(code).toContain('classDef hot fill:#f96');
    expect(code).toContain('class a1,a2 hot');
    // cdn is not drawn here.
    expect(code).not.toContain('class cdn,a1 hot');
    // db is an outline: its own fill would hide that.
    expect(code).not.toContain('style db');
    expect(code).not.toContain('click');
  });

  it('keeps what comes before the header', () => {
    const code = partCode(
      read(
        `---\ntitle: Infra\n---\nflowchart TD\n  subgraph g\n    A\n  end\n`,
      ),
      'g',
    ) as string;
    expect(code.startsWith('---\ntitle: Infra\n---\nflowchart TD\n')).toBe(
      true,
    );
  });

  it('quotes labels of outlines safely', () => {
    const code = partCode(
      read(
        'flowchart TD\n  X["say &quot;hi&quot;"] --> A\n  subgraph g\n    A\n  end\n',
      ),
      'g',
    ) as string;
    expect(read(code).nodes.has('X')).toBe(true);
  });
});
