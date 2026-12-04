import type { FlowEdge, FlowModel } from './parse';

export interface FlowDiffSide {
  /** Node ids. */
  nodes: string[];
  /** Edge keys, as in the model the side belongs to. */
  edges: string[];
  /** Subgraph ids. */
  groups: string[];
}

/**
 * What changed from one version of a flowchart to another.
 *
 * - added:   in `after` only (keys and ids as in `after`)
 * - removed: in `before` only (keys and ids as in `before`)
 * - changed: in both, saying something else or drawn as another shape
 *
 * Nodes and groups are matched by id; lines by the nodes they join, so a
 * line that is written elsewhere, or given another id, is the same line.
 */
export interface FlowDiff {
  added: FlowDiffSide;
  removed: FlowDiffSide;
  changed: Pick<FlowDiffSide, 'nodes' | 'groups'>;
}

export function flowDiff(before: FlowModel, after: FlowModel): FlowDiff {
  const added: FlowDiffSide = { nodes: [], edges: [], groups: [] };
  const removed: FlowDiffSide = { nodes: [], edges: [], groups: [] };
  const changed: FlowDiff['changed'] = { nodes: [], groups: [] };

  for (const [id, node] of after.nodes) {
    const old = before.nodes.get(id);
    if (!old) added.nodes.push(id);
    else if (old.text !== node.text || old.shape !== node.shape)
      changed.nodes.push(id);
  }
  for (const id of before.nodes.keys()) {
    if (!after.nodes.has(id)) removed.nodes.push(id);
  }

  const oldGroups = new Map(before.subgraphs.map((group) => [group.id, group]));
  const newGroups = new Set(after.subgraphs.map((group) => group.id));
  for (const group of after.subgraphs) {
    const old = oldGroups.get(group.id);
    if (!old) added.groups.push(group.id);
    else if (old.title !== group.title) changed.groups.push(group.id);
  }
  for (const group of before.subgraphs) {
    if (!newGroups.has(group.id)) removed.groups.push(group.id);
  }

  // Lines between the same two nodes are matched one for one.
  const pending = new Map<string, FlowEdge[]>();
  for (const edge of before.edges) {
    const key = ends(edge);
    pending.set(key, [...(pending.get(key) ?? []), edge]);
  }
  for (const edge of after.edges) {
    const same = pending.get(ends(edge));
    if (same?.length) same.shift();
    else added.edges.push(edge.key);
  }
  for (const left of pending.values()) {
    removed.edges.push(...left.map((edge) => edge.key));
  }

  return { added, removed, changed };
}

/** How many things a diff counts, in each of its three kinds. */
export function diffCounts(diff: FlowDiff): {
  added: number;
  removed: number;
  changed: number;
} {
  const count = (side: Partial<FlowDiffSide>) =>
    (side.nodes?.length ?? 0) +
    (side.edges?.length ?? 0) +
    (side.groups?.length ?? 0);
  return {
    added: count(diff.added),
    removed: count(diff.removed),
    changed: count(diff.changed),
  };
}

function ends(edge: FlowEdge): string {
  return `${edge.from}\u0000${edge.to}`;
}
