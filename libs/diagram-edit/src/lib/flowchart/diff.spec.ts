import { diffCounts, flowDiff } from './diff';
import { type FlowModel, parseFlowchart } from './parse';

function read(code: string): FlowModel {
  const model = parseFlowchart(code);
  if (!model) throw new Error('not a flowchart');
  return model;
}

const BEFORE = `flowchart LR
  subgraph edge [Edge]
    cdn[CDN] --> lb[Load balancer]
  end
  subgraph old [Old]
    legacy[Legacy]
  end
  lb --> api[API]
  lb --> legacy
  api --> db[(DB)]
`;

const AFTER = `flowchart LR
  subgraph edge [Edge network]
    cdn[CDN] --> lb[Load balancer]
  end
  lb --> api[API service]
  api --> db[(DB)]
  api --> cache[(Cache)]
`;

describe('flowDiff', () => {
  it('finds what was added, removed and changed', () => {
    const diff = flowDiff(read(BEFORE), read(AFTER));
    expect(diff.added.nodes).toEqual(['cache']);
    expect(diff.removed.nodes).toEqual(['legacy']);
    expect(diff.changed.nodes).toEqual(['api']);
    expect(diff.added.groups).toEqual([]);
    expect(diff.removed.groups).toEqual(['old']);
    expect(diff.changed.groups).toEqual(['edge']);
    // Lines are named as in the version they belong to.
    expect(diff.added.edges).toEqual(['L_api_cache_0']);
    expect(diff.removed.edges).toEqual(['L_lb_legacy_0']);
    expect(diffCounts(diff)).toEqual({ added: 2, removed: 3, changed: 2 });
  });

  it('matches lines by the nodes they join, one for one', () => {
    const diff = flowDiff(
      read('flowchart TD\n  a --> b\n  a --> b\n'),
      read('flowchart TD\n  a e9@--> b\n'),
    );
    expect(diff.added.edges).toEqual([]);
    expect(diff.removed.edges).toHaveLength(1);
  });

  it('finds nothing between a version and itself', () => {
    expect(diffCounts(flowDiff(read(AFTER), read(AFTER)))).toEqual({
      added: 0,
      removed: 0,
      changed: 0,
    });
  });
});
