import type { EditResult, VisualAction, VisualDocument } from '../model';
import { erAdapter } from './adapter';

const SHOP = [
  'erDiagram',
  '  CUSTOMER ||--o{ ORDER : places',
  '  ORDER ||--|{ LINE_ITEM : contains',
  '  CUSTOMER {',
  '    string email PK',
  '  }',
  '',
].join('\n');

const PLACES = 'id_entity-CUSTOMER-0_entity-ORDER-1_0';
const CONTAINS = 'id_entity-ORDER-1_entity-LINE_ITEM-2_1';

function open(code = SHOP): VisualDocument {
  const document = erAdapter.open(code);
  if (!document) throw new Error('not understood');
  return document;
}

function apply(action: VisualAction, code = SHOP): string {
  const outcome: EditResult = open(code).apply(action);
  if (!outcome.ok) throw new Error(outcome.reason);
  // Whatever is written, the editor can read it again.
  expect(erAdapter.open(outcome.code)).not.toBeNull();
  return outcome.code;
}

describe('ER diagrams on the canvas', () => {
  it('offers entities and relationships, with a menu for each end and the line', () => {
    const document = open();
    expect(document.elements.map((element) => element.name)).toEqual([
      'Entity “CUSTOMER”',
      'Entity “ORDER”',
      'Entity “LINE_ITEM”',
      'Relationship “places” between “CUSTOMER” and “ORDER”',
      'Relationship “contains” between “ORDER” and “LINE_ITEM”',
    ]);
    const places = document.elements[3];
    expect(places.ref).toEqual({ type: 'edge', id: PLACES });
    expect(
      places.variantGroups?.map((group) => [group.id, group.value]),
    ).toEqual([
      ['from', 'exactly-one'],
      ['to', 'zero-or-more'],
      ['line', 'identifying'],
    ]);
  });

  describe('renaming an entity', () => {
    it('renames it everywhere when the new text can be its name', () => {
      const code = apply({
        type: 'setText',
        target: { type: 'node', id: 'CUSTOMER' },
        text: 'Buyer',
      });
      expect(code).toBe(SHOP.replace(/CUSTOMER/g, 'Buyer'));
    });

    it('gives it an alias on its block when the text cannot be a name', () => {
      const code = apply({
        type: 'setText',
        target: { type: 'node', id: 'CUSTOMER' },
        text: 'Customer account',
      });
      expect(code).toContain('  CUSTOMER["Customer account"] {');
      expect(code).toContain('  CUSTOMER ||--o{ ORDER : places');
    });

    it('adds a line with the alias for an entity named only in relationships', () => {
      const code = apply({
        type: 'setText',
        target: { type: 'node', id: 'ORDER' },
        text: '注文 (order)',
      });
      expect(code).toBe(`${SHOP.trimEnd()}\n  ORDER["注文 (order)"]\n`);
    });

    it('writes what Mermaid takes no part of in an alias as entity codes', () => {
      const code = apply({
        type: 'setText',
        target: { type: 'node', id: 'ORDER' },
        text: 'Say "hi", 50% a\\b #1;',
      });
      expect(code).toContain(
        'ORDER["Say #quot;hi#quot;, 50#37; a#92;b #35;1;"]',
      );
      expect(erAdapter.open(code)?.elements[1].text).toBe(
        'Say "hi", 50% a\\b #1;',
      );
    });

    it('changes an alias it already has', () => {
      const code = apply(
        {
          type: 'setText',
          target: { type: 'node', id: 'p' },
          text: 'Somebody',
        },
        'erDiagram\n  p[Person]\n  p ||--o{ A : owns\n',
      );
      expect(code).toBe('erDiagram\n  p["Somebody"]\n  p ||--o{ A : owns\n');
    });

    it('names a new entity after the text typed over its first one', () => {
      const added = apply({
        type: 'add',
        text: 'New entity',
        from: { type: 'node', id: 'ORDER' },
      });
      expect(added).toContain('  New_entity["New entity"]');
      const outcome = open(added).apply({
        type: 'setText',
        target: { type: 'node', id: 'New_entity' },
        text: 'Invoice',
      });
      if (!outcome.ok) throw new Error(outcome.reason);
      expect(outcome.code).toBe(
        `${SHOP.trimEnd()}\n  ORDER ||--o{ Invoice : "relates to"\n`,
      );
      expect(outcome.select).toEqual([{ type: 'node', id: 'Invoice' }]);
    });

    it('keeps the name of one added on its own, and drops its alias', () => {
      const added = apply({ type: 'add', text: 'New entity' });
      expect(
        apply(
          {
            type: 'setText',
            target: { type: 'node', id: 'New_entity' },
            text: 'Invoice',
          },
          added,
        ),
      ).toBe(`${SHOP.trimEnd()}\n  Invoice\n`);
    });

    it('does not take the name of another entity', () => {
      const code = apply({
        type: 'setText',
        target: { type: 'node', id: 'CUSTOMER' },
        text: 'ORDER',
      });
      expect(code).toContain('CUSTOMER["ORDER"] {');
    });

    it('renames it in styles too', () => {
      const code = apply(
        {
          type: 'setText',
          target: { type: 'node', id: 'A' },
          text: 'Account',
        },
        'erDiagram\n  A ||--o{ B : x\n  style A fill:#fde\n  class A,B big\n',
      );
      expect(code).toBe(
        'erDiagram\n  Account ||--o{ B : x\n  style Account fill:#fde\n  class Account,B big\n',
      );
    });
  });

  describe('relationships', () => {
    it('rewords one, quoting words that need it', () => {
      expect(
        apply({
          type: 'setText',
          target: { type: 'edge', id: PLACES },
          text: 'places an order',
        }),
      ).toContain('CUSTOMER ||--o{ ORDER : "places an order"');
      expect(
        apply({
          type: 'setText',
          target: { type: 'edge', id: PLACES },
          text: 'orders',
        }),
      ).toContain('CUSTOMER ||--o{ ORDER : orders');
    });

    it('changes how many at either end, and the line, one at a time', () => {
      const start = apply({
        type: 'setVariant',
        target: { type: 'edge', id: PLACES },
        group: 'from',
        variant: 'zero-or-one',
      });
      expect(start).toContain('CUSTOMER |o--o{ ORDER : places');
      const end = apply({
        type: 'setVariant',
        target: { type: 'edge', id: PLACES },
        group: 'to',
        variant: 'one-or-more',
      });
      expect(end).toContain('CUSTOMER ||--|{ ORDER : places');
      const line = apply({
        type: 'setVariant',
        target: { type: 'edge', id: PLACES },
        group: 'line',
        variant: 'non-identifying',
      });
      expect(line).toContain('CUSTOMER ||..o{ ORDER : places');
    });

    it('connects two entities', () => {
      const outcome = open().apply({
        type: 'connect',
        from: { type: 'node', id: 'LINE_ITEM' },
        to: { type: 'node', id: 'CUSTOMER' },
        text: 'is bought by',
      });
      if (!outcome.ok) throw new Error(outcome.reason);
      expect(outcome.code).toBe(
        `${SHOP.trimEnd()}\n  LINE_ITEM ||--o{ CUSTOMER : "is bought by"\n`,
      );
      expect(outcome.select).toEqual([
        { type: 'edge', id: 'id_entity-LINE_ITEM-2_entity-CUSTOMER-0_2' },
      ]);
    });
  });

  describe('adding', () => {
    it('adds an entity named after its text', () => {
      const outcome = open().apply({ type: 'add', text: 'Invoice' });
      if (!outcome.ok) throw new Error(outcome.reason);
      expect(outcome.code).toBe(`${SHOP.trimEnd()}\n  Invoice\n`);
      expect(outcome.editText).toEqual({ type: 'node', id: 'Invoice' });
    });

    it('gives one whose text cannot be a name an alias', () => {
      expect(apply({ type: 'add', text: 'New entity' })).toBe(
        `${SHOP.trimEnd()}\n  New_entity["New entity"]\n`,
      );
      expect(apply({ type: 'add', text: '新しいエンティティ!' })).toBe(
        `${SHOP.trimEnd()}\n  ENTITY["新しいエンティティ!"]\n`,
      );
    });

    it('adds one connected from another', () => {
      expect(
        apply({
          type: 'add',
          text: 'Invoice',
          from: { type: 'node', id: 'ORDER' },
        }),
      ).toBe(`${SHOP.trimEnd()}\n  ORDER ||--o{ Invoice : "relates to"\n`);
    });
  });

  describe('deleting', () => {
    it('takes an entity with its attributes and relationships', () => {
      expect(
        apply({
          type: 'delete',
          targets: [{ type: 'node', id: 'CUSTOMER' }],
        }),
      ).toBe('erDiagram\n  ORDER ||--|{ LINE_ITEM : contains\n');
    });

    it('keeps an entity that was only named in a relationship that goes', () => {
      expect(
        apply({
          type: 'delete',
          targets: [{ type: 'edge', id: CONTAINS }],
        }),
      ).toBe(
        'erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  LINE_ITEM\n  CUSTOMER {\n    string email PK\n  }\n',
      );
    });

    it('takes a deleted entity out of the styles, but leaves the others', () => {
      expect(
        apply(
          { type: 'delete', targets: [{ type: 'node', id: 'A' }] },
          'erDiagram\n  A ||--o{ B : x\n  style A fill:#fde\n  class A,B big\n',
        ),
      ).toBe('erDiagram\n  B\n  class B big\n');
    });
  });

  it('has no groups', () => {
    const outcome = open().apply({
      type: 'group',
      targets: [{ type: 'node', id: 'ORDER' }],
    });
    expect(outcome.ok).toBe(false);
  });
});
