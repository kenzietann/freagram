import {
  type EditResult,
  type ElementRef,
  type Variant,
  type VisualAction,
  type VisualAdapter,
  type VisualDocument,
  type VisualElement,
  failed,
  naming,
} from '../model';
import {
  EDGE_ARROWS,
  type EdgeArrow,
  type Outcome,
  addNode,
  arrowOf,
  connect,
  group,
  removeAll,
  setEdgeArrow,
  setEdgeText,
  setGroupText,
  setNodeShape,
  setNodeText,
  ungroup,
} from './edit';
import {
  type ChainStatement,
  type FlowModel,
  type FlowShape,
  SHAPE_BRACKETS,
  parseFlowchart,
} from './parse';

/** The shapes on offer, in the order of the menu. */
export const NODE_SHAPES: readonly Variant[] = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'stadium', label: 'Pill' },
  { id: 'diamond', label: 'Decision' },
  { id: 'circle', label: 'Circle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'cylinder', label: 'Database' },
  { id: 'subroutine', label: 'Subprocess' },
  { id: 'lean-right', label: 'Input / output' },
  { id: 'trapezoid', label: 'Trapezoid' },
  { id: 'doublecircle', label: 'Double circle' },
  { id: 'odd', label: 'Flag' },
];

export const EDGE_STYLES: readonly Variant[] = [
  { id: 'arrow', label: 'Arrow' },
  { id: 'line', label: 'Line' },
  { id: 'dotted', label: 'Dotted arrow' },
  { id: 'thick', label: 'Thick arrow' },
];

function describe(model: FlowModel): VisualElement[] {
  const elements: VisualElement[] = [];
  const isGroup = (id: string) =>
    model.subgraphs.some((subgraph) => subgraph.id === id);
  const textOf = (id: string) =>
    model.nodes.get(id)?.text ??
    model.subgraphs.find((subgraph) => subgraph.id === id)?.title ??
    id;
  const refOf = (id: string): ElementRef => ({
    type: isGroup(id) ? 'group' : 'node',
    id,
  });

  for (const node of model.nodes.values()) {
    elements.push({
      ref: { type: 'node', id: node.id },
      text: node.text,
      ...naming('Node “{text}”', { text: node.text }),
      source: (node.defining ?? node.tokens[0]).range,
      variant: node.shape === 'other' ? null : node.shape,
      variants: NODE_SHAPES,
      canEditText: true,
      canConnect: true,
      canGroup: true,
      canUngroup: false,
    });
  }
  for (const edge of model.edges) {
    const statement = model.statements[edge.statement] as ChainStatement;
    const link = statement.links[edge.link];
    const label = link.label?.text ?? '';
    elements.push({
      ref: { type: 'edge', id: edge.key },
      text: label,
      // (With what it says, where it says something: two edges between the
      // same nodes can then be told apart in a list.)
      ...(label
        ? naming('Edge “{text}” from “{from}” to “{to}”', {
            text: label,
            from: textOf(edge.from),
            to: textOf(edge.to),
          })
        : naming('Edge from “{from}” to “{to}”', {
            from: textOf(edge.from),
            to: textOf(edge.to),
          })),
      source: link.range,
      variant: arrowOf(link.plain),
      variants: EDGE_STYLES,
      canEditText: true,
      canConnect: false,
      canGroup: false,
      canUngroup: false,
      from: refOf(edge.from),
      to: refOf(edge.to),
    });
  }
  for (const subgraph of model.subgraphs) {
    // (Mermaid does not draw a subgraph that has nothing in it.)
    if (subgraph.owns.length === 0) continue;
    elements.push({
      ref: { type: 'group', id: subgraph.id },
      text: subgraph.title,
      ...naming('Group “{text}”', { text: subgraph.title || subgraph.id }),
      source: model.statements[subgraph.open].range,
      variant: null,
      variants: [],
      canEditText: true,
      // Mermaid can draw an edge to a group as a whole.
      canConnect: true,
      canGroup: false,
      canUngroup: true,
    });
  }
  return elements;
}

function result(
  outcome: Outcome,
  select: ElementRef[],
  editText?: ElementRef,
): EditResult {
  if (!('code' in outcome)) return failed(outcome.reason);
  return {
    ok: true,
    code: outcome.code,
    select,
    ...(editText && { editText }),
  };
}

function apply(model: FlowModel, action: VisualAction): EditResult {
  switch (action.type) {
    case 'setText': {
      const { target, text } = action;
      if (target.type === 'node') {
        return result(setNodeText(model, target.id, text), [target]);
      }
      if (target.type === 'edge') {
        return result(setEdgeText(model, target.id, text), [target]);
      }
      if (target.type === 'group') {
        const outcome = setGroupText(model, target.id, text);
        return result(outcome, [
          { type: 'group', id: outcome.id ?? target.id },
        ]);
      }
      break;
    }
    case 'setVariant': {
      const { target, variant } = action;
      if (target.type === 'node' && variant in SHAPE_BRACKETS) {
        return result(setNodeShape(model, target.id, variant as FlowShape), [
          target,
        ]);
      }
      if (target.type === 'edge' && variant in EDGE_ARROWS) {
        return result(setEdgeArrow(model, target.id, variant as EdgeArrow), [
          target,
        ]);
      }
      break;
    }
    case 'add': {
      if (action.from && action.from.type !== 'node') break;
      const outcome = addNode(model, action.from?.id, action.text);
      const added: ElementRef = { type: 'node', id: outcome.id ?? '' };
      return result(outcome, [added], added);
    }
    case 'connect': {
      const ends = ['node', 'group'];
      if (!ends.includes(action.from.type) || !ends.includes(action.to.type)) {
        break;
      }
      const outcome = connect(model, action.from.id, action.to.id);
      return result(outcome, [{ type: 'edge', id: outcome.key ?? '' }]);
    }
    case 'delete': {
      const ids = (type: ElementRef['type']) =>
        action.targets
          .filter((target) => target.type === type)
          .map((target) => target.id);
      return result(
        removeAll(model, ids('node'), ids('edge'), ids('group')),
        [],
      );
    }
    case 'group': {
      if (action.targets.some((target) => target.type !== 'node')) {
        return failed('Only nodes can be put into a group.');
      }
      const outcome = group(
        model,
        action.targets.map((target) => target.id),
        action.text,
      );
      const made: ElementRef = { type: 'group', id: outcome.id ?? '' };
      return result(outcome, [made], made);
    }
    case 'ungroup': {
      const { target } = action;
      if (target.type !== 'group') break;
      // What was in the frame stays selected, so the same nodes can be
      // grouped again straight away.
      const held =
        model.subgraphs.find((subgraph) => subgraph.id === target.id)
          ?.members ?? [];
      return result(
        ungroup(model, target.id),
        held.map((id) => ({ type: 'node', id })),
      );
    }
  }
  return failed('That cannot be done to this part of a flowchart.');
}

class FlowchartDocument implements VisualDocument {
  readonly kind = 'flowchart' as const;
  readonly addLabel = 'node';
  readonly connectionLabel = 'edge';
  readonly supportsGroups = true;
  readonly elements: readonly VisualElement[];

  constructor(private readonly model: FlowModel) {
    this.elements = describe(model);
  }

  get code(): string {
    return this.model.code;
  }

  apply(action: VisualAction): EditResult {
    try {
      return apply(this.model, action);
    } catch {
      // A change that cannot be worked out is a change not made.
      return failed('That change could not be written into the code.');
    }
  }
}

/** Visual editing for flowcharts (`flowchart` / `graph`). */
export const flowchartAdapter: VisualAdapter = {
  kind: 'flowchart',
  open(code) {
    const model = parseFlowchart(code);
    // Source that was not fully understood is not edited: the edit could
    // land on the wrong edge.
    return model?.understood ? new FlowchartDocument(model) : null;
  },
};
