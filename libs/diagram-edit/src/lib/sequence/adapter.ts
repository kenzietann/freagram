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
  MESSAGE_ARROWS,
  type Outcome,
  addMessage,
  addParticipant,
  nth,
  remove,
  setMessageArrow,
  setMessageText,
  setNoteText,
  setParticipantKind,
  setParticipantText,
} from './edit';
import {
  type MessageStatement,
  type NoteStatement,
  type SequenceModel,
  parseSequence,
} from './parse';

export const PARTICIPANT_KINDS: readonly Variant[] = [
  { id: 'participant', label: 'Box' },
  { id: 'actor', label: 'Person' },
];

export const MESSAGE_STYLES: readonly Variant[] = [
  { id: 'solid', label: 'Arrow' },
  { id: 'dashed', label: 'Dashed arrow (reply)' },
  { id: 'async', label: 'Open arrow (async)' },
  { id: 'async-dashed', label: 'Dashed open arrow' },
  { id: 'cross', label: 'Cross (lost)' },
  { id: 'line', label: 'Line' },
  { id: 'dashed-line', label: 'Dashed line' },
];

function describe(model: SequenceModel): VisualElement[] {
  const elements: VisualElement[] = [];
  const textOf = (id: string) =>
    model.participants.find((participant) => participant.id === id)?.text ?? id;

  for (const participant of model.participants) {
    const configured = participant.declaration?.configured ?? false;
    elements.push({
      ref: { type: 'participant', id: participant.id },
      text: participant.text,
      ...naming('Participant “{text}”', { text: participant.text }),
      source: participant.declaration?.range ?? participant.uses[0].range,
      // Never declared, it is drawn as a box.
      variant: configured ? null : (participant.keyword ?? 'participant'),
      variants: configured ? [] : PARTICIPANT_KINDS,
      canEditText: true,
      canConnect: true,
      canGroup: false,
      canUngroup: false,
    });
  }
  model.messages.forEach((message, index) => {
    const style = Object.keys(MESSAGE_ARROWS).find(
      (name) => MESSAGE_ARROWS[name] === message.arrow,
    );
    const first = textOf(message.from.id);
    const second = textOf(message.to.id);
    // `A<<->>B` points both ways, `A/|-B` back at A.
    const named = message.arrow.startsWith('<<')
      ? naming('Message “{text}” between “{from}” and “{to}”', {
          text: message.text,
          from: first,
          to: second,
        })
      : /^[/\\]/.test(message.arrow)
        ? naming('Message “{text}” from “{from}” to “{to}”', {
            text: message.text,
            from: second,
            to: first,
          })
        : naming('Message “{text}” from “{from}” to “{to}”', {
            text: message.text,
            from: first,
            to: second,
          });
    elements.push({
      ref: { type: 'message', id: String(index) },
      text: message.text,
      ...named,
      source: message.range,
      variant: style ?? null,
      variants: MESSAGE_STYLES,
      canEditText: true,
      canConnect: false,
      canGroup: false,
      canUngroup: false,
      from: { type: 'participant', id: message.from.id },
      to: { type: 'participant', id: message.to.id },
    });
  });
  model.notes.forEach((note, index) => {
    elements.push({
      ref: { type: 'note', id: String(index) },
      text: note.text,
      ...naming('Note “{text}”', { text: note.text }),
      source: note.range,
      variant: null,
      variants: [],
      canEditText: true,
      canConnect: false,
      canGroup: false,
      canUngroup: false,
    });
  });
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

function apply(model: SequenceModel, action: VisualAction): EditResult {
  switch (action.type) {
    case 'setText': {
      const { target, text } = action;
      if (target.type === 'participant') {
        const outcome = setParticipantText(model, target.id, text);
        return result(outcome, [
          { type: 'participant', id: outcome.id ?? target.id },
        ]);
      }
      if (target.type === 'message') {
        return result(setMessageText(model, Number(target.id), text), [target]);
      }
      if (target.type === 'note') {
        return result(setNoteText(model, Number(target.id), text), [target]);
      }
      break;
    }
    case 'setVariant': {
      const { target, variant } = action;
      if (
        target.type === 'participant' &&
        (variant === 'participant' || variant === 'actor')
      ) {
        return result(setParticipantKind(model, target.id, variant), [target]);
      }
      if (target.type === 'message' && variant in MESSAGE_ARROWS) {
        return result(
          setMessageArrow(model, Number(target.id), MESSAGE_ARROWS[variant]),
          [target],
        );
      }
      break;
    }
    case 'add': {
      const outcome = addParticipant(model, action.text);
      const added: ElementRef = { type: 'participant', id: outcome.id ?? '' };
      return result(outcome, [added], added);
    }
    case 'connect': {
      if (
        action.from.type !== 'participant' ||
        action.to.type !== 'participant'
      ) {
        break;
      }
      const outcome = addMessage(
        model,
        action.from.id,
        action.to.id,
        action.text,
      );
      const added: ElementRef = {
        type: 'message',
        id: String(outcome.index ?? 0),
      };
      return result(outcome, [added], added);
    }
    case 'delete': {
      const of = <T>(type: ElementRef['type'], list: readonly T[]) =>
        new Set(
          action.targets
            .filter((target) => target.type === type)
            .map((target) => nth(list as never[], target.id) as T | undefined)
            .filter((found): found is T => found !== undefined),
        );
      return result(
        remove(
          model,
          new Set(
            action.targets
              .filter((target) => target.type === 'participant')
              .map((target) => target.id),
          ),
          of<MessageStatement>('message', model.messages),
          of<NoteStatement>('note', model.notes),
        ),
        [],
      );
    }
    case 'group':
    case 'ungroup':
      return failed('Sequence diagrams have no groups to edit here.');
  }
  return failed('That cannot be done to this part of a sequence diagram.');
}

class SequenceDocument implements VisualDocument {
  readonly kind = 'sequence' as const;
  readonly addLabel = 'participant';
  readonly connectionLabel = 'message';
  readonly supportsGroups = false;
  readonly elements: readonly VisualElement[];

  constructor(private readonly model: SequenceModel) {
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

/** Visual editing for sequence diagrams. */
export const sequenceAdapter: VisualAdapter = {
  kind: 'sequence',
  open(code) {
    const model = parseSequence(code);
    return model?.understood ? new SequenceDocument(model) : null;
  },
};
