import { parseEr, relationshipId } from './parse';

const SHOP = [
  'erDiagram',
  '  CUSTOMER ||--o{ ORDER : places',
  '  ORDER ||--|{ LINE-ITEM : contains',
  '  CUSTOMER }|..|| "Delivery address" : "uses for shipping"',
  '  p[Person] {',
  '    string name',
  '  }',
  '  CUSTOMER {',
  '    string email PK "their login"',
  '  }',
  '',
].join('\n');

describe('parseEr', () => {
  it('is not for other kinds of diagram', () => {
    expect(parseEr('flowchart TD\n  A --> B')).toBeNull();
  });

  it('reads entities in the order Mermaid counts them, with aliases and blocks', () => {
    const model = parseEr(SHOP);
    expect(model?.understood).toBe(true);
    expect(
      model?.entities.map((entity) => [entity.id, entity.number, entity.text]),
    ).toEqual([
      ['CUSTOMER', 0, 'CUSTOMER'],
      ['ORDER', 1, 'ORDER'],
      ['LINE-ITEM', 2, 'LINE-ITEM'],
      ['Delivery address', 3, 'Delivery address'],
      ['p', 4, 'Person'],
    ]);
    expect(model?.entities[0].block?.name.id).toBe('CUSTOMER');
    const block = model?.entities[0].block?.block;
    expect(SHOP.slice(block?.from, block?.to)).toBe(
      '{\n    string email PK "their login"\n  }',
    );
  });

  it('reads both ends, the line and the label of each relationship', () => {
    const model = parseEr(SHOP);
    const [places, , uses] = model?.relationships ?? [];
    expect(places).toMatchObject({
      left: 'exactly-one',
      right: 'zero-or-more',
      line: 'identifying',
      label: 'places',
    });
    expect(uses).toMatchObject({
      left: 'one-or-more',
      right: 'exactly-one',
      line: 'non-identifying',
      label: 'uses for shipping',
    });
    expect(SHOP.slice(uses.specRange.from, uses.specRange.to)).toBe('}|..||');
    expect(SHOP.slice(uses.labelRange.from, uses.labelRange.to)).toBe(
      '"uses for shipping"',
    );
  });

  it('names relationships the way Mermaid names their lines', () => {
    const model = parseEr(SHOP);
    if (!model) throw new Error('not read');
    expect(
      model.relationships.map((one) => relationshipId(model, one)),
    ).toEqual([
      'id_entity-CUSTOMER-0_entity-ORDER-1_0',
      'id_entity-ORDER-1_entity-LINE-ITEM-2_1',
      'id_entity-CUSTOMER-0_entity-Delivery address-3_2',
    ]);
  });

  it('counts an entity first declared on its own before the ones it relates to', () => {
    const model = parseEr(
      'erDiagram\n  X {\n  string a\n  }\n  A ||--o{ B : r\n  B ||--o{ X : s\n',
    );
    if (!model) throw new Error('not read');
    expect(
      model.relationships.map((one) => relationshipId(model, one)),
    ).toEqual(['id_entity-A-1_entity-B-2_0', 'id_entity-B-2_entity-X-0_1']);
  });

  it('understands front matter, comments, direction and styles', () => {
    const model = parseEr(
      [
        '---',
        'title: Shop',
        '---',
        'erDiagram',
        '  %% the people',
        '  direction LR',
        '  A ||--o{ B : has',
        '  style A fill:#fde',
        '  classDef big font-size:20px',
        '  class A,B big',
      ].join('\n'),
    );
    expect(model?.understood).toBe(true);
    const names = model?.statements.flatMap((statement) =>
      statement.type === 'plain' ? statement.names.map((name) => name.id) : [],
    );
    expect(names).toEqual(['A', 'A', 'B']);
  });

  it.each([
    [
      'cardinalities in words',
      'erDiagram\n  A one or more to zero or more B : x',
    ],
    [
      'an unquoted label of several words',
      'erDiagram\n  A ||--o{ B : has many',
    ],
    ['a relationship without a label', 'erDiagram\n  A ||--o{ B'],
    ['an unclosed block', 'erDiagram\n  A {\n  string a\n'],
    ['a block in a block', 'erDiagram\n  A {\n  B {\n  }\n  }'],
    ['an alias in a relationship', 'erDiagram\n  a["A"] ||--o{ B : x'],
    ['something unknown', 'erDiagram\n  A ~~ B'],
  ])('does not claim to understand %s', (_, code) => {
    expect(parseEr(code)?.understood).toBe(false);
  });
});
