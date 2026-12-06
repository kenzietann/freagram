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
  type Outcome,
  type RelationshipPart,
  addAttribute,
  addEntity,
  attributeText,
  addRelationship,
  remove,
  setAttribute,
  setEntityText,
  setRelationshipLabel,
  setRelationshipPart,
} from './edit';
import {
  type ErAttribute,
  type ErModel,
  parseEr,
  relationshipId,
} from './parse';

/** An attribute's id: its entity's, and its place there (`CUSTOMER:0`). */
export function attributeId(entity: string, index: number): string {
  return `${entity}:${index}`;
}

function attributeOf(model: ErModel, id: string): ErAttribute | undefined {
  const at = id.lastIndexOf(':');
  const entity = model.entities.find((each) => each.id === id.slice(0, at));
  return entity?.attributes[Number(id.slice(at + 1))];
}

/** How many, at one end of a relationship. */
export const CARDINALITIES: readonly Variant[] = [
  { id: 'exactly-one', label: 'Exactly one' },
  { id: 'zero-or-one', label: 'Zero or one' },
  { id: 'one-or-more', label: 'One or more' },
  { id: 'zero-or-more', label: 'Zero or more' },
];

export const ER_LINES: readonly Variant[] = [
  { id: 'identifying', label: 'Solid line (identifying)' },
  { id: 'non-identifying', label: 'Dashed line (non-identifying)' },
];

/** The menus a relationship has, by the part of it each one changes. */
export const RELATIONSHIP_GROUPS: Record<RelationshipPart, string> = {
  from: 'At the start',
  to: 'At the end',
  line: 'Line',
};

function describe(model: ErModel): VisualElement[] {
  const elements: VisualElement[] = [];
  const textOf = (id: string) =>
    model.entities.find((entity) => entity.id === id)?.text ?? id;

  for (const entity of model.entities) {
    const declaration = entity.block ?? entity.aliased;
    elements.push({
      ref: { type: 'node', id: entity.id },
      text: entity.text,
      ...naming('Entity “{text}”', { text: entity.text }),
      source: declaration?.range ?? entity.uses[0]?.range ?? null,
      variant: null,
      variants: [],
      canEditText: true,
      canConnect: true,
      canGroup: false,
      canUngroup: false,
      canAddMember: true,
    });
    for (const attribute of entity.attributes) {
      elements.push({
        ref: { type: 'attribute', id: attributeId(entity.id, attribute.index) },
        text: attributeText(attribute),
        ...naming('Attribute “{text}” of “{entity}”', {
          text: `${attribute.type} ${attribute.name}`,
          entity: entity.text,
        }),
        source: attribute.range,
        variant: null,
        variants: [],
        canEditText: true,
        canConnect: false,
        canGroup: false,
        canUngroup: false,
      });
    }
  }
  for (const relationship of model.relationships) {
    elements.push({
      ref: { type: 'edge', id: relationshipId(model, relationship) },
      text: relationship.label,
      ...naming('Relationship “{text}” between “{from}” and “{to}”', {
        text: relationship.label,
        from: textOf(relationship.from.id),
        to: textOf(relationship.to.id),
      }),
      source: relationship.range,
      variant: null,
      variants: [],
      variantGroups: [
        {
          id: 'from',
          label: RELATIONSHIP_GROUPS.from,
          options: CARDINALITIES,
          value: relationship.left,
        },
        {
          id: 'to',
          label: RELATIONSHIP_GROUPS.to,
          options: CARDINALITIES,
          value: relationship.right,
        },
        {
          id: 'line',
          label: RELATIONSHIP_GROUPS.line,
          options: ER_LINES,
          value: relationship.line,
        },
      ],
      canEditText: true,
      canConnect: false,
      canGroup: false,
      canUngroup: false,
      from: { type: 'node', id: relationship.from.id },
      to: { type: 'node', id: relationship.to.id },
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

/** The relationship an edge's id stands for. */
function relationshipNumber(model: ErModel, id: string): number {
  return model.relationships.findIndex(
    (relationship) => relationshipId(model, relationship) === id,
  );
}

/** The id an edge will have once `code` is drawn. */
function edgeAfter(code: string, number: number): ElementRef[] {
  const model = parseEr(code);
  const relationship = model?.relationships[number];
  return model && relationship
    ? [{ type: 'edge', id: relationshipId(model, relationship) }]
    : [];
}

function apply(model: ErModel, action: VisualAction): EditResult {
  switch (action.type) {
    case 'setText': {
      const { target, text } = action;
      if (target.type === 'node') {
        const outcome = setEntityText(model, target.id, text);
        return result(outcome, [{ type: 'node', id: outcome.id ?? target.id }]);
      }
      if (target.type === 'attribute') {
        const attribute = attributeOf(model, target.id);
        if (!attribute) break;
        return result(
          setAttribute(model, attribute.entity, attribute.index, text),
          [target],
        );
      }
      if (target.type === 'edge') {
        const number = relationshipNumber(model, target.id);
        const outcome = setRelationshipLabel(model, number, text);
        return 'code' in outcome
          ? result(outcome, edgeAfter(outcome.code, number))
          : failed(outcome.reason);
      }
      break;
    }
    case 'setVariant': {
      const { target, variant, group } = action;
      if (
        target.type === 'edge' &&
        (group === 'from' || group === 'to' || group === 'line')
      ) {
        const number = relationshipNumber(model, target.id);
        const outcome = setRelationshipPart(model, number, group, variant);
        return 'code' in outcome
          ? result(outcome, edgeAfter(outcome.code, number))
          : failed(outcome.reason);
      }
      break;
    }
    case 'add': {
      const from = action.from?.type === 'node' ? action.from.id : undefined;
      const outcome = addEntity(model, action.text, from);
      const added: ElementRef = { type: 'node', id: outcome.id ?? '' };
      return result(outcome, [added], added);
    }
    case 'connect': {
      if (action.from.type !== 'node' || action.to.type !== 'node') break;
      const outcome = addRelationship(
        model,
        action.from.id,
        action.to.id,
        action.text,
      );
      if (!('code' in outcome)) return failed(outcome.reason);
      const added = edgeAfter(outcome.code, outcome.number ?? 0);
      return result(outcome, added, added[0]);
    }
    case 'addMember': {
      if (action.target.type !== 'node') break;
      const outcome = addAttribute(model, action.target.id, action.text);
      const added: ElementRef = {
        type: 'attribute',
        id: attributeId(action.target.id, outcome.index ?? 0),
      };
      return result(outcome, [added], added);
    }
    case 'delete': {
      const entities = new Set(
        action.targets
          .filter((target) => target.type === 'node')
          .map((target) => target.id),
      );
      const relationships = new Set(
        action.targets
          .filter((target) => target.type === 'edge')
          .map((target) => relationshipNumber(model, target.id))
          .filter((number) => number >= 0),
      );
      const attributes = action.targets
        .filter((target) => target.type === 'attribute')
        .map((target) => attributeOf(model, target.id))
        .filter((attribute) => attribute !== undefined);
      return result(remove(model, entities, relationships, attributes), []);
    }
    case 'group':
    case 'ungroup':
      return failed('ER diagrams have no groups to edit here.');
  }
  return failed('That cannot be done to this part of an ER diagram.');
}

class ErDocument implements VisualDocument {
  readonly kind = 'er' as const;
  readonly addLabel = 'entity';
  readonly connectionLabel = 'relationship';
  readonly memberLabel = 'attribute';
  readonly supportsGroups = false;
  readonly elements: readonly VisualElement[];

  constructor(private readonly model: ErModel) {
    this.elements = describe(model);
  }

  get code(): string {
    return this.model.code;
  }

  apply(action: VisualAction): EditResult {
    try {
      return apply(this.model, action);
    } catch {
      return failed('That change could not be written into the code.');
    }
  }
}

/** Visual editing for ER diagrams. */
export const erAdapter: VisualAdapter = {
  kind: 'er',
  open(code) {
    const model = parseEr(code);
    return model?.understood ? new ErDocument(model) : null;
  },
};
