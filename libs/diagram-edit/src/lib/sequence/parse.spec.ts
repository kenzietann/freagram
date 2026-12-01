import { type SequenceModel, parseSequence } from './parse';

function read(lines: string[]): SequenceModel {
  const model = parseSequence(lines.join('\n') + '\n');
  if (!model) throw new Error('not a sequence diagram');
  return model;
}
/** What is written at a place in the source; fails if there is no place. */
const at = (
  model: SequenceModel,
  range: { from: number; to: number } | null | undefined,
) => {
  if (!range) throw new Error('nothing there');
  return model.code.slice(range.from, range.to);
};
/** For values a test knows to be there. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
}

describe('parseSequence', () => {
  it('is null for anything that is not a sequence diagram', () => {
    expect(parseSequence('flowchart TD\n  A --> B\n')).toBeNull();
    expect(parseSequence('')).toBeNull();
    expect(parseSequence('sequenceDiagrams\n')).toBeNull();
  });

  it('reads the header behind front matter, directives and comments', () => {
    const model = read([
      '---',
      'title: Demo',
      '---',
      '%%{init: {"theme": "forest"}}%%',
      '%% a comment',
      'sequenceDiagram',
      '    Alice->>Bob: Hi',
    ]);
    expect(model.understood).toBe(true);
    expect(at(model, model.header)).toBe('sequenceDiagram');
    expect(model.messages).toHaveLength(1);
  });

  describe('participants', () => {
    it('are drawn in the order they are first mentioned', () => {
      const model = read([
        'sequenceDiagram',
        '    participant B as Bob',
        '    actor A',
        '    C->>A: Hello',
        '    A->>D: Hello',
        '    Note over E: Late',
      ]);
      expect(model.understood).toBe(true);
      expect(
        model.participants.map(({ id, text, keyword }) => ({
          id,
          text,
          keyword,
        })),
      ).toEqual([
        { id: 'B', text: 'Bob', keyword: 'participant' },
        { id: 'A', text: 'A', keyword: 'actor' },
        { id: 'C', text: 'C', keyword: null },
        { id: 'D', text: 'D', keyword: null },
        { id: 'E', text: 'E', keyword: null },
      ]);
    });

    it('knows where a declaration is written, part by part', () => {
      const model = read([
        'sequenceDiagram',
        '    participant db as The #quot;big#quot; database',
      ]);
      const [participant] = model.participants;
      const declaration = must(participant.declaration);
      expect(participant.text).toBe('The "big" database');
      expect(at(model, declaration.keywordRange)).toBe('participant');
      expect(at(model, declaration.name.range)).toBe('db');
      expect(at(model, declaration.alias?.range)).toBe(
        'The #quot;big#quot; database',
      );
      expect(at(model, declaration.range)).toBe(
        'participant db as The #quot;big#quot; database',
      );
    });

    it('reads names of several words, created ones and ones with a look of their own', () => {
      const model = read([
        'sequenceDiagram',
        '    participant Payment service',
        '    create actor U as User',
        '    participant Q@{ "type": "queue" } as Jobs',
        '    Payment service->>U: Receipt',
      ]);
      expect(model.understood).toBe(true);
      expect(model.participants.map((participant) => participant.id)).toEqual([
        'Payment service',
        'U',
        'Q',
      ]);
      expect(model.participants[2].declaration?.configured).toBe(true);
      expect(model.participants[2].text).toBe('Jobs');
      expect(at(model, model.participants[1].declaration?.keywordRange)).toBe(
        'actor',
      );
    });

    it('collects every place a name is written', () => {
      const model = read([
        'sequenceDiagram',
        '    participant A',
        '    A->>B: one',
        '    B-->>A: two',
        '    Note over A,B: both',
        '    activate A',
        '    deactivate A',
      ]);
      const a = model.participants[0];
      expect(a.uses.map((use) => at(model, use.range))).toEqual([
        'A',
        'A',
        'A',
        'A',
        'A',
        'A',
      ]);
      expect(a.uses.map((use) => use.range.from)).toEqual(
        [...model.code.matchAll(/\bA\b/g)].map((match) => match.index),
      );
    });
  });

  describe('messages', () => {
    it.each([
      '->>',
      '-->>',
      '->',
      '-->',
      '-x',
      '--x',
      '-)',
      '--)',
      '<<->>',
      '<<-->>',
      // Half arrowheads, forwards and backwards, solid and dotted.
      '-|\\',
      '-|/',
      '-\\\\',
      '-//',
      '/|-',
      '\\|-',
      '//-',
      '\\\\-',
      '--|\\',
      '--|/',
      '--\\\\',
      '--//',
      '/|--',
      '\\|--',
      '//--',
      '\\\\--',
    ])('reads %s', (arrow) => {
      const model = read([
        'sequenceDiagram',
        `    Alice${arrow}Bob: Hello there`,
      ]);
      expect(model.understood).toBe(true);
      const [message] = model.messages;
      expect(message).toMatchObject({ arrow, text: 'Hello there' });
      expect(message.from.id).toBe('Alice');
      expect(message.to.id).toBe('Bob');
      expect(at(model, message.arrowRange)).toBe(arrow);
      expect(at(model, message.textRange)).toBe('Hello there');
    });

    it('reads activation marks, spacing and names with spaces or dashes', () => {
      const model = read([
        'sequenceDiagram',
        '    Front-end ->> + Back end : Request',
        '    Back end-->>-Front-end:Response #35;1; A->>B: next',
        '    A->>B:',
      ]);
      expect(model.understood).toBe(true);
      const [request, response, , silent] = model.messages;
      expect(request).toMatchObject({ text: 'Request' });
      expect(request.from.id).toBe('Front-end');
      expect(request.to.id).toBe('Back end');
      expect(request.activation?.sign).toBe('+');
      expect(at(model, request.activation?.range)).toBe('+');
      expect(response.activation?.sign).toBe('-');
      // `#35;` is a character; the `;` behind it ends the statement.
      expect(response.text).toBe('Response #1');
      expect(silent.text).toBe('');
      expect(silent.textRange.from).toBe(silent.textRange.to);
    });

    it('stops reading a line at a comment', () => {
      const model = read([
        'sequenceDiagram',
        '    # a comment line',
        '    %% another',
        '    A->>B: Hello # not part of it',
        '    B->>A: Fine %% this is, though',
      ]);
      expect(model.understood).toBe(true);
      expect(model.messages.map((message) => message.text)).toEqual([
        'Hello',
        'Fine %% this is, though',
      ]);
    });

    it('reads several statements on one line', () => {
      const model = read(['sequenceDiagram; A->>B: one; B->>A: two']);
      expect(model.understood).toBe(true);
      expect(model.messages.map((message) => message.text)).toEqual([
        'one',
        'two',
      ]);
    });
  });

  it('reads notes', () => {
    const model = read([
      'sequenceDiagram',
      '    Note right of A: Thinking<br/>hard',
      '    note over A,B: Both',
      '    Note left of B:tight',
    ]);
    expect(model.understood).toBe(true);
    expect(
      model.notes.map((note) => ({
        names: note.names.map((name) => name.id),
        text: note.text,
      })),
    ).toEqual([
      { names: ['A'], text: 'Thinking\nhard' },
      { names: ['A', 'B'], text: 'Both' },
      { names: ['B'], text: 'tight' },
    ]);
    expect(at(model, model.notes[1].namesRange)).toBe('A,B');
  });

  it('knows how deep in blocks each statement is', () => {
    const model = read([
      'sequenceDiagram',
      '    A->>B: start',
      '    loop Every minute',
      '        A->>B: ping',
      '        alt up',
      '            B-->>A: pong',
      '        else down',
      '            B--xA: nothing',
      '        end',
      '    end',
      '    box Team',
      '        participant C',
      '    end',
    ]);
    expect(model.understood).toBe(true);
    expect(
      model.statements.map(
        (statement) => `${statement.type}:${statement.depth}`,
      ),
    ).toEqual([
      'message:0',
      'open:0',
      'message:1',
      'open:1',
      'message:2',
      'branch:1',
      'message:2',
      'close:1',
      'close:0',
      'open:0',
      'participant:1',
      'close:0',
    ]);
  });

  it('passes over statements it has no need to look into', () => {
    const model = read([
      'sequenceDiagram',
      '    autonumber 10 5',
      '    title: The handshake',
      '    accTitle: Handshake',
      '    accDescr {',
      '        Two parties',
      '        shake hands',
      '    }',
      '    links A: {"Dashboard": "https://example.com"}',
      '    A->>B: Hi',
    ]);
    expect(model.understood).toBe(true);
    expect(model.statements.map((statement) => statement.type)).toEqual([
      'plain',
      'plain',
      'plain',
      'plain',
      'naming',
      'message',
    ]);
  });

  it.each([
    ['a line that is no statement', '    this is not a statement'],
    ['an arrow it does not know', '    A=>>B: no such arrow'],
    ['a message without a colon', '    A->>B'],
    ['a block that is never closed', '    loop forever'],
    ['a name with brackets in a message', '    A (old)->>B: Hi'],
  ])('says so when it meets %s', (_what, line) => {
    const model = read(['sequenceDiagram', '    A->>B: Hi', line]);
    expect(model.understood).toBe(false);
    expect(model.messages[0].text).toBe('Hi');
  });
});
