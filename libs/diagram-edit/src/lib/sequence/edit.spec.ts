import type { ElementRef, VisualAction } from '../model';
import { sequenceAdapter } from './adapter';
import { parseSequence } from './parse';

const participant = (id: string): ElementRef => ({ type: 'participant', id });
const message = (index: number): ElementRef => ({
  type: 'message',
  id: String(index),
});
const note = (index: number): ElementRef => ({
  type: 'note',
  id: String(index),
});

function run(lines: string[], action: VisualAction) {
  const document = sequenceAdapter.open(lines.join('\n') + '\n');
  if (!document) throw new Error('The source was not understood');
  const result = document.apply(action);
  if (!result.ok) throw new Error(`Refused: ${result.reason}`);
  expect(parseSequence(result.code)?.understood).toBe(true);
  return {
    lines: result.code.slice(0, -1).split('\n'),
    select: result.select,
    editText: result.editText,
  };
}
const edit = (lines: string[], action: VisualAction) =>
  run(lines, action).lines;

function refuse(lines: string[], action: VisualAction): string {
  const result = sequenceAdapter.open(lines.join('\n') + '\n')?.apply(action);
  if (!result || result.ok) throw new Error('Expected a refusal');
  return result.reason;
}

const setText = (target: ElementRef, text: string): VisualAction => ({
  type: 'setText',
  target,
  text,
});
const setVariant = (target: ElementRef, variant: string): VisualAction => ({
  type: 'setVariant',
  target,
  variant,
});
const remove = (...targets: ElementRef[]): VisualAction => ({
  type: 'delete',
  targets,
});

describe('editing a sequence diagram', () => {
  describe('the name of a participant', () => {
    it('changes the name it is shown under, if it has one', () => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    participant A as Alice  # the client',
            '    A->>B: Hi',
          ],
          setText(participant('A'), 'Alicia'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant A as Alicia  # the client',
        '    A->>B: Hi',
      ]);
    });

    it('renames it everywhere when its name is what it is written by', () => {
      const result = run(
        [
          'sequenceDiagram',
          '    Alice->>+Bob: Hello',
          '    Bob-->>-Alice: Hi',
          '    Note over Alice,Bob: Friends',
          '    activate Alice',
          '    deactivate Alice',
          '    Bob->>Alice: Alice, are you there?',
        ],
        setText(participant('Alice'), 'Alicia'),
      );
      expect(result.lines).toEqual([
        'sequenceDiagram',
        '    Alicia->>+Bob: Hello',
        '    Bob-->>-Alicia: Hi',
        '    Note over Alicia,Bob: Friends',
        '    activate Alicia',
        '    deactivate Alicia',
        // What people say is not what they are called.
        '    Bob->>Alicia: Alice, are you there?',
      ]);
      expect(result.select).toEqual([participant('Alicia')]);
    });

    it('renames a declared participant that has no other name', () => {
      expect(
        edit(
          ['sequenceDiagram', '    actor User', '    User->>API: Call'],
          setText(participant('User'), 'Signed in user'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    actor Signed in user',
        '    Signed in user->>API: Call',
      ]);
    });

    it('keeps the id and shows the name, when the name cannot be an id', () => {
      expect(
        edit(
          ['sequenceDiagram', '    participant api', '    api->>db: Query'],
          setText(participant('api'), 'API (v2)'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant api as API (v2)',
        '    api->>db: Query',
      ]);
      // Somebody else has that name already.
      expect(
        edit(
          ['sequenceDiagram', '    participant api', '    api->>db: Query'],
          setText(participant('api'), 'db'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant api as db',
        '    api->>db: Query',
      ]);
    });

    it('declares a participant to give it such a name — without moving anyone', () => {
      const lines = edit(
        [
          'sequenceDiagram',
          '    autonumber',
          '    participant first',
          '    web->>api: Request',
          '    api->>db: Query',
        ],
        setText(participant('api'), 'API: public'),
      );
      expect(lines).toEqual([
        'sequenceDiagram',
        '    autonumber',
        '    participant first',
        '    participant web',
        '    participant api as API: public',
        '    web->>api: Request',
        '    api->>db: Query',
      ]);
      expect(
        parseSequence(lines.join('\n'))?.participants.map(({ id }) => id),
      ).toEqual(['first', 'web', 'api', 'db']);
    });

    it('refuses a name nobody could be written by, and an empty one', () => {
      expect(
        refuse(
          ['sequenceDiagram', '    participant Payment service'],
          setText(participant('Payment service'), 'Payments (new)'),
        ),
      ).toMatch(/characters/);
      expect(
        refuse(
          ['sequenceDiagram', '    A->>B: Hi'],
          setText(participant('A'), ' '),
        ),
      ).toMatch(/needs a name/);
      expect(
        refuse(
          ['sequenceDiagram', '    A->>B: Hi'],
          setText(participant('Z'), 'x'),
        ),
      ).toMatch(/no longer/);
    });

    it('does not take a keyword for a name', () => {
      expect(
        edit(
          ['sequenceDiagram', '    A->>B: Hi'],
          setText(participant('A'), 'Note taker'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant A as Note taker',
        '    A->>B: Hi',
      ]);
    });
  });

  describe('how a participant is drawn', () => {
    it('changes the keyword of its declaration', () => {
      expect(
        edit(
          ['sequenceDiagram', '    participant U as User', '    U->>A: Hi'],
          setVariant(participant('U'), 'actor'),
        ),
      ).toEqual(['sequenceDiagram', '    actor U as User', '    U->>A: Hi']);
      expect(
        edit(
          ['sequenceDiagram', '    create actor U', '    A->>U: Hi'],
          setVariant(participant('U'), 'participant'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    create participant U',
        '    A->>U: Hi',
      ]);
    });

    it('declares a participant that was only mentioned, where it keeps its place', () => {
      expect(
        edit(
          ['sequenceDiagram', '    A->>B: Hi', '    B->>C: Hi'],
          setVariant(participant('B'), 'actor'),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant A',
        '    actor B',
        '    A->>B: Hi',
        '    B->>C: Hi',
      ]);
    });

    it('leaves a participant alone whose look is set in the code', () => {
      expect(
        refuse(
          ['sequenceDiagram', '    participant Q@{ "type": "queue" }'],
          setVariant(participant('Q'), 'actor'),
        ),
      ).toMatch(/set in the code/);
    });
  });

  describe('adding', () => {
    it('adds a participant at the right, ready to be named', () => {
      const result = run(['sequenceDiagram', '    Alice->>Bob: Hi'], {
        type: 'add',
      });
      expect(result.lines).toEqual([
        'sequenceDiagram',
        '    Alice->>Bob: Hi',
        '    participant New participant',
      ]);
      expect(result.select).toEqual([participant('New participant')]);
      expect(result.editText).toEqual(participant('New participant'));
      expect(
        parseSequence(result.lines.join('\n'))?.participants.map(
          ({ id }) => id,
        ),
      ).toEqual(['Alice', 'Bob', 'New participant']);

      const second = run(result.lines, { type: 'add' });
      expect(second.select).toEqual([participant('New participant 2')]);
    });

    it('adds the first participant of an empty diagram', () => {
      expect(run(['sequenceDiagram'], { type: 'add' }).lines).toEqual([
        'sequenceDiagram',
        '    participant New participant',
      ]);
    });

    it('adds a message from one participant to another, ready to be worded', () => {
      const result = run(
        [
          'sequenceDiagram',
          '  participant A',
          '  participant B',
          '  A->>B: First',
        ],
        { type: 'connect', from: participant('B'), to: participant('A') },
      );
      expect(result.lines).toEqual([
        'sequenceDiagram',
        '  participant A',
        '  participant B',
        '  A->>B: First',
        '  B->>A: Message',
      ]);
      expect(result.select).toEqual([message(1)]);
      expect(result.editText).toEqual(message(1));
    });

    it('adds a message from a participant to itself', () => {
      expect(
        edit(['sequenceDiagram', '    A->>B: Hi'], {
          type: 'connect',
          from: participant('A'),
          to: participant('A'),
        }),
      ).toEqual(['sequenceDiagram', '    A->>B: Hi', '    A->>A: Message']);
    });
  });

  describe('messages', () => {
    it.each([
      ['Hello again', 'Hello again'],
      ['  padded  ', 'padded'],
      ['two\nlines', 'two<br/>lines'],
      ['Issue #42; urgent', 'Issue #35;42#59; urgent'],
      ['a heart: ♥', 'a heart: ♥'],
      ['', ''],
    ])('words a message %j as %j', (text, written) => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    A->>B: Hello   # greeting',
            '    B-->>A: Hi',
          ],
          setText(message(0), text),
        ),
      ).toEqual([
        'sequenceDiagram',
        `    A->>B: ${written}   # greeting`,
        '    B-->>A: Hi',
      ]);
    });

    it('gives words to a message that had none', () => {
      expect(
        edit(
          ['sequenceDiagram', '    A->>B:'],
          setText(message(0), 'Now it speaks'),
        ),
      ).toEqual(['sequenceDiagram', '    A->>B: Now it speaks']);
    });

    it.each([
      ['solid', 'A->>+B: Hi'],
      ['dashed', 'A-->>+B: Hi'],
      ['async', 'A-)+B: Hi'],
      ['async-dashed', 'A--)+B: Hi'],
      ['cross', 'A-x+B: Hi'],
      ['line', 'A->+B: Hi'],
      ['dashed-line', 'A-->+B: Hi'],
    ])('draws it as %s', (style, written) => {
      expect(
        edit(
          ['sequenceDiagram', '    A<<->>+B: Hi'],
          setVariant(message(0), style),
        ),
      ).toEqual(['sequenceDiagram', `    ${written}`]);
    });

    it('deletes a message', () => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    A->>B: one',
            '    B->>A: two  # reply',
            '    A->>B: three',
          ],
          remove(message(1)),
        ),
      ).toEqual(['sequenceDiagram', '    A->>B: one', '    A->>B: three']);
    });

    it('takes the other half of an activation along', () => {
      const lines = [
        'sequenceDiagram',
        '    A->>+B: Request',
        '    B->>+C: Query',
        '    C-->>-B: Rows',
        '    B-->>-A: Response',
      ];
      expect(edit(lines, remove(message(0)))).toEqual([
        'sequenceDiagram',
        '    B->>+C: Query',
        '    C-->>-B: Rows',
        '    B-->>A: Response',
      ]);
      expect(edit(lines, remove(message(3)))).toEqual([
        'sequenceDiagram',
        '    A->>B: Request',
        '    B->>+C: Query',
        '    C-->>-B: Rows',
      ]);
      expect(
        edit(
          [
            'sequenceDiagram',
            '    A->>B: Request',
            '    activate B',
            '    B-->>-A: Response',
          ],
          remove(message(1)),
        ),
      ).toEqual(['sequenceDiagram', '    A->>B: Request']);
    });

    it('removes a block that is left with nothing in it', () => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    A->>B: start',
            '    loop Every minute',
            '        alt up',
            '            A->>B: ping',
            '        else down',
            '        end',
            '    end',
            '    opt Maybe',
            '        B->>A: stays',
            '    end',
          ],
          remove(message(1)),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    A->>B: start',
        '    opt Maybe',
        '        B->>A: stays',
        '    end',
      ]);
    });
  });

  describe('notes', () => {
    it('rewords and deletes them', () => {
      const lines = [
        'sequenceDiagram',
        '    A->>B: Hi',
        '    Note right of B: Old thought',
        '    Note over A,B:tight',
      ];
      expect(edit(lines, setText(note(0), 'New\nthought'))).toEqual([
        'sequenceDiagram',
        '    A->>B: Hi',
        '    Note right of B: New<br/>thought',
        '    Note over A,B:tight',
      ]);
      expect(edit(lines, setText(note(1), 'roomy'))).toEqual([
        'sequenceDiagram',
        '    A->>B: Hi',
        '    Note right of B: Old thought',
        '    Note over A,B: roomy',
      ]);
      expect(edit(lines, remove(note(0)))).toEqual([
        'sequenceDiagram',
        '    A->>B: Hi',
        '    Note over A,B:tight',
      ]);
      expect(refuse(lines, setText(note(0), ''))).toMatch(/needs some text/);
    });
  });

  describe('deleting a participant', () => {
    it('removes everything it took part in', () => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    participant A as Alice',
            '    participant B as Bob',
            '    participant C',
            '    A->>+B: Hello',
            '    B->>C: Forward',
            '    Note over B: Thinking',
            '    Note over A,B: Both',
            '    loop Retry',
            '        B->>C: Again',
            '    end',
            '    activate B',
            '    B-->>-A: Bye',
            '    deactivate B',
            '    A->>C: Direct',
            '    links B: {"Docs": "https://example.com"}',
          ],
          remove(participant('B')),
        ),
      ).toEqual([
        'sequenceDiagram',
        '    participant A as Alice',
        '    participant C',
        '    Note over A: Both',
        '    A->>C: Direct',
      ]);
    });

    it('removes a box that is left empty', () => {
      expect(
        edit(
          [
            'sequenceDiagram',
            '    box Team',
            '        participant A',
            '    end',
            '    participant B',
          ],
          remove(participant('A')),
        ),
      ).toEqual(['sequenceDiagram', '    participant B']);
    });
  });

  describe('what the document says about itself', () => {
    it('lists participants, messages and notes', () => {
      const document = sequenceAdapter.open(
        [
          'sequenceDiagram',
          '    actor U as User',
          '    U->>API: Sign in',
          '    API--)U: Token',
          '    Note over API: Checks the password',
          '    participant Q@{ "type": "queue" }',
          '',
        ].join('\n'),
      );
      expect(
        document?.elements.map((element) => ({
          ref: `${element.ref.type}:${element.ref.id}`,
          name: element.name,
          variant: element.variant,
        })),
      ).toEqual([
        { ref: 'participant:U', name: 'Participant “User”', variant: 'actor' },
        {
          ref: 'participant:API',
          name: 'Participant “API”',
          variant: 'participant',
        },
        { ref: 'participant:Q', name: 'Participant “Q”', variant: null },
        {
          ref: 'message:0',
          name: 'Message “Sign in” from “User” to “API”',
          variant: 'solid',
        },
        {
          ref: 'message:1',
          name: 'Message “Token” from “API” to “User”',
          variant: 'async-dashed',
        },
        { ref: 'note:0', name: 'Note “Checks the password”', variant: null },
      ]);
      expect(document?.supportsGroups).toBe(false);
      expect(document?.addLabel).toBe('participant');
      expect(document?.connectionLabel).toBe('message');
    });

    it('says which way a message points, and offers no style it does not have', () => {
      const document = sequenceAdapter.open(
        [
          'sequenceDiagram',
          '    A<<->>B: Both ways',
          '    A-|\\B: Half a head',
          '    A/|--B: Back again',
          '',
        ].join('\n'),
      );
      expect(
        document?.elements
          .filter((element) => element.ref.type === 'message')
          .map((element) => [element.name, element.variant]),
      ).toEqual([
        ['Message “Both ways” between “A” and “B”', null],
        ['Message “Half a head” from “A” to “B”', null],
        ['Message “Back again” from “B” to “A”', null],
      ]);
    });

    it('turns an arrow it does not offer into one it does', () => {
      expect(
        edit(
          ['sequenceDiagram', '    A/|--B: Back again'],
          setVariant(message(0), 'dashed'),
        ),
      ).toEqual(['sequenceDiagram', '    A-->>B: Back again']);
    });

    it('is not offered for source it does not fully understand', () => {
      expect(sequenceAdapter.open('sequenceDiagram\n  A->>B\n')).toBeNull();
      expect(sequenceAdapter.open('flowchart TD\n  A --> B\n')).toBeNull();
    });

    it('answers "no" rather than failing for an action that makes no sense', () => {
      const document = sequenceAdapter.open('sequenceDiagram\n  A->>B: Hi\n');
      for (const action of [
        setVariant(message(0), 'zigzag'),
        setVariant(participant('A'), 'robot'),
        setText({ type: 'node', id: 'A' }, 'x'),
        { type: 'group', targets: [participant('A')] } as VisualAction,
        {
          type: 'connect',
          from: message(0),
          to: participant('A'),
        } as VisualAction,
        setText(message(7), 'x'),
      ]) {
        expect(document?.apply(action)).toEqual({
          ok: false,
          reason: expect.any(String),
        });
      }
    });
  });
});
