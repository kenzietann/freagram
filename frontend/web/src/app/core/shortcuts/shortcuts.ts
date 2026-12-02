import { Injectable, computed, signal } from '@angular/core';
import { msg } from '../i18n/i18n.service';

/**
 * Keyboard shortcuts: one list of what can be done from the keyboard, the
 * keys that do it by default, and the keys this person chose instead (kept on
 * this device, like the theme and the language).
 *
 * A key combination is written as text, `Mod+Shift+KeyN`: the modifiers, then
 * the physical key (`KeyboardEvent.code`), so that a shortcut is the same key
 * on every keyboard layout and with Alt or Shift held. `Mod` is ⌘ on a Mac
 * and Ctrl elsewhere.
 */
export type ShortcutGroup = 'canvas' | 'shapes' | 'view' | 'editor' | 'app';

export interface ShortcutDefinition {
  id: string;
  group: ShortcutGroup;
  /** What it does, in English (translated where it is shown). */
  label: string;
  /** The keys that do it until the person picks others. Empty: none. */
  keys: string;
  /** For a shape: the variant it gives the selected node. */
  variant?: string;
}

export const SHORTCUT_GROUPS: readonly {
  id: ShortcutGroup;
  label: string;
  hint: string;
}[] = [
  {
    id: 'canvas',
    label: msg('Editing on the canvas'),
    hint: msg('When the diagram has the focus (click on it first).'),
  },
  {
    id: 'shapes',
    label: msg('Shapes'),
    hint: msg('Give the selected node a shape.'),
  },
  {
    id: 'view',
    label: msg('Moving around'),
    hint: msg('Zoom and fit the drawing, when it has the focus.'),
  },
  {
    id: 'editor',
    label: msg('Diagram'),
    hint: msg('Anywhere in the editor, even while typing code.'),
  },
  {
    id: 'app',
    label: msg('Everywhere'),
    hint: msg('On any page, when you are not typing.'),
  },
];

const shape = (
  variant: string,
  label: string,
  keys: string,
): ShortcutDefinition => ({
  id: `shape.${variant}`,
  group: 'shapes',
  label,
  keys,
  variant,
});

export const SHORTCUTS: readonly ShortcutDefinition[] = [
  { id: 'add', group: 'canvas', label: msg('Add a node'), keys: 'KeyN' },
  {
    id: 'addConnected',
    group: 'canvas',
    label: msg('Add a node connected from the selected one'),
    keys: 'Shift+KeyN',
  },
  {
    id: 'editText',
    group: 'canvas',
    label: msg('Edit the text of what is selected'),
    keys: 'Enter',
  },
  {
    id: 'connect',
    group: 'canvas',
    label: msg('Connect the selected one to…'),
    keys: 'KeyC',
  },
  {
    id: 'shapeMenu',
    group: 'canvas',
    label: msg('Choose a shape or line style'),
    keys: 'KeyS',
  },
  {
    id: 'selectAll',
    group: 'canvas',
    label: msg('Select everything'),
    keys: 'Mod+KeyA',
  },
  {
    id: 'selectNext',
    group: 'canvas',
    label: msg('Select the next thing'),
    keys: 'BracketRight',
  },
  {
    id: 'selectPrevious',
    group: 'canvas',
    label: msg('Select the previous thing'),
    keys: 'BracketLeft',
  },
  {
    id: 'group',
    group: 'canvas',
    label: msg('Put the selection into a group'),
    keys: 'KeyG',
  },
  {
    id: 'ungroup',
    group: 'canvas',
    label: msg('Ungroup'),
    keys: 'Shift+KeyG',
  },
  {
    id: 'resetPlace',
    group: 'canvas',
    label: msg('Put back where it was drawn'),
    keys: 'KeyR',
  },
  {
    id: 'delete',
    group: 'canvas',
    label: msg('Delete what is selected'),
    keys: 'Delete',
  },
  {
    id: 'deselect',
    group: 'canvas',
    label: msg('Select nothing'),
    keys: 'Escape',
  },

  shape('rect', msg('Rectangle'), 'Shift+Digit1'),
  shape('rounded', msg('Rounded'), 'Shift+Digit2'),
  shape('stadium', msg('Pill'), 'Shift+Digit3'),
  shape('diamond', msg('Decision'), 'Shift+Digit4'),
  shape('circle', msg('Circle'), 'Shift+Digit5'),
  shape('hexagon', msg('Hexagon'), 'Shift+Digit6'),
  shape('cylinder', msg('Database'), 'Shift+Digit7'),
  shape('subroutine', msg('Subprocess'), 'Shift+Digit8'),
  shape('lean-right', msg('Input / output'), 'Shift+Digit9'),
  shape('trapezoid', msg('Trapezoid'), 'Shift+Digit0'),
  shape('doublecircle', msg('Double circle'), ''),
  shape('odd', msg('Flag'), ''),

  { id: 'zoomIn', group: 'view', label: msg('Zoom in'), keys: 'Equal' },
  { id: 'zoomOut', group: 'view', label: msg('Zoom out'), keys: 'Minus' },
  {
    id: 'fit',
    group: 'view',
    label: msg('Fit the drawing to the window'),
    keys: 'Digit0',
  },
  {
    id: 'actualSize',
    group: 'view',
    label: msg('Actual size'),
    keys: 'Digit1',
  },
  {
    id: 'fullscreen',
    group: 'view',
    label: msg('Full screen'),
    keys: 'KeyF',
  },

  {
    id: 'save',
    group: 'editor',
    label: msg('Save a version now'),
    keys: 'Mod+KeyS',
  },
  {
    id: 'toggleCode',
    group: 'editor',
    label: msg('Show or hide the code'),
    keys: 'Mod+Backslash',
  },
  {
    id: 'clearAll',
    group: 'editor',
    label: msg('Clear the whole diagram'),
    keys: 'Mod+Shift+Backspace',
  },
  {
    id: 'history',
    group: 'editor',
    label: msg('Show or hide the version history'),
    keys: 'Mod+Shift+KeyH',
  },

  {
    id: 'help',
    group: 'app',
    label: msg('Show the keyboard shortcuts'),
    keys: 'Shift+Slash',
  },
  {
    id: 'newDiagram',
    group: 'app',
    label: msg('New diagram (on the diagrams page)'),
    keys: 'KeyN',
  },
];

/** Keys that are not shortcuts: they always do what they do. */
export const FIXED_SHORTCUTS: readonly { label: string; keys: string[] }[] = [
  { label: msg('Undo'), keys: ['Mod+KeyZ'] },
  { label: msg('Redo'), keys: ['Mod+Shift+KeyZ', 'Mod+KeyY'] },
  { label: msg('Move what is selected'), keys: ['Shift+Arrows'] },
  { label: msg('Pan the drawing'), keys: ['Arrows'] },
  { label: msg('Edit text'), keys: ['F2'] },
  { label: msg('Delete what is selected'), keys: ['Backspace'] },
  { label: msg('Select more than one'), keys: ['Shift+Click'] },
];

const STORAGE_KEY = 'freagram.shortcuts';
const MODIFIERS = ['Mod', 'Alt', 'Shift'] as const;
const IS_MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Keys that are only ever modifiers: a shortcut needs something more. */
const MODIFIER_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
  'Fn',
  'Shift',
  'Control',
  'Alt',
  'Meta',
]);

/** The physical key for a character, when the event does not say. */
const CODES_OF_KEYS: Record<string, string> = {
  '=': 'Equal',
  '-': 'Minus',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  '/': 'Slash',
  '?': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  ',': 'Comma',
  '.': 'Period',
  '`': 'Backquote',
  ' ': 'Space',
};

/** The physical key of a key press: `KeyN`, `Digit1`, `Equal`… */
function codeOf(event: KeyboardEvent): string {
  // "+" and "−" zoom whichever key and keypad they are typed on.
  if (event.code === 'NumpadAdd') return 'Equal';
  if (event.code === 'NumpadSubtract') return 'Minus';
  if (/^Numpad\d$/.test(event.code)) return `Digit${event.code.slice(6)}`;
  if (event.code) return event.code;
  // A key press made up by a script or an unusual keyboard: work it out.
  const key = event.key;
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^\d$/.test(key)) return `Digit${key}`;
  return CODES_OF_KEYS[key] ?? key;
}

/** The combination a key press makes, or null for a modifier on its own. */
export function comboOf(event: KeyboardEvent): string | null {
  const code = codeOf(event);
  if (!code || MODIFIER_CODES.has(code) || MODIFIER_CODES.has(event.key))
    return null;
  const parts: string[] = [];
  if (IS_MAC ? event.metaKey : event.ctrlKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  // "?" is the help key on every layout, wherever the layout puts it.
  if (event.key === '?') return [...parts, 'Shift', 'Slash'].join('+');
  // "+" is Shift and "=" on most keyboards; it zooms in like "=".
  const plus = event.key === '+' || event.key === '_';
  if (event.shiftKey && !plus) parts.push('Shift');
  parts.push(plus ? (event.key === '+' ? 'Equal' : 'Minus') : code);
  return parts.join('+');
}

/** Whether a combination has a key, and modifiers that are known. */
export function isCombo(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  const parts = value.split('+');
  const key = parts.pop();
  return (
    !!key &&
    /^[A-Za-z0-9]+$/.test(key) &&
    parts.every((part) => (MODIFIERS as readonly string[]).includes(part))
  );
}

const KEY_NAMES: Record<string, string> = {
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Backquote: '`',
  Space: 'Space',
  Escape: 'Esc',
  Delete: 'Del',
  Backspace: IS_MAC ? '⌫' : 'Backspace',
  Enter: IS_MAC ? '↩' : 'Enter',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Arrows: '←↑↓→',
  Click: 'Click',
};

/** The keys of a combination, as they are printed on the keyboard. */
export function keyLabels(combo: string): string[] {
  if (!combo) return [];
  return combo.split('+').map((part) => {
    if (part === 'Mod') return IS_MAC ? '⌘' : 'Ctrl';
    if (part === 'Alt') return IS_MAC ? '⌥' : 'Alt';
    if (part === 'Shift') return IS_MAC ? '⇧' : 'Shift';
    if (/^Key[A-Z]$/.test(part)) return part.slice(3);
    if (/^Digit\d$/.test(part)) return part.slice(5);
    if (/^Numpad\d$/.test(part)) return part.slice(6);
    return KEY_NAMES[part] ?? part;
  });
}

function read(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {};
    const known = new Set(SHORTCUTS.map((shortcut) => shortcut.id));
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([id, combo]) => known.has(id) && isCombo(combo),
      ),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

@Injectable({ providedIn: 'root' })
export class Shortcuts {
  /** The person's own choices, by shortcut id. */
  private readonly custom = signal<Record<string, string>>(read());

  /** Every shortcut with the keys it has now. */
  readonly all = computed(() => {
    const custom = this.custom();
    return SHORTCUTS.map((shortcut) => ({
      ...shortcut,
      current: custom[shortcut.id] ?? shortcut.keys,
      changed: shortcut.id in custom && custom[shortcut.id] !== shortcut.keys,
    }));
  });

  readonly changed = computed(() => this.all().some((entry) => entry.changed));

  private readonly byId = computed(
    () => new Map(this.all().map((entry) => [entry.id, entry.current])),
  );

  /** The keys of one shortcut ('' if it has none). */
  keys(id: string): string {
    return this.byId().get(id) ?? '';
  }

  /** The keys of one shortcut, for a tooltip: "Add a node (N)". */
  hint(id: string): string {
    const labels = keyLabels(this.keys(id));
    return labels.length ? ` (${labels.join(IS_MAC ? '' : '+')})` : '';
  }

  /** Whether a key press is this shortcut. */
  is(event: KeyboardEvent, id: string): boolean {
    const keys = this.keys(id);
    return !!keys && comboOf(event) === keys;
  }

  /** Which of `ids` a key press is, if any. */
  match<T extends string>(event: KeyboardEvent, ids: readonly T[]): T | null {
    const combo = comboOf(event);
    if (!combo) return null;
    return ids.find((id) => this.keys(id) === combo) ?? null;
  }

  /**
   * Other shortcuts that the same keys would trigger in the same place. Keys
   * only clash within a group, or with a shortcut that works everywhere.
   */
  clashes(id: string, combo: string): ShortcutDefinition[] {
    if (!combo) return [];
    const self = SHORTCUTS.find((shortcut) => shortcut.id === id);
    if (!self) return [];
    const together = (a: ShortcutGroup, b: ShortcutGroup) =>
      a === b ||
      a === 'editor' ||
      b === 'editor' ||
      ((a === 'canvas' || a === 'shapes' || a === 'view') &&
        (b === 'canvas' || b === 'shapes' || b === 'view'));
    return this.all().filter(
      (other) =>
        other.id !== id &&
        other.current === combo &&
        together(self.group, other.group) &&
        // "New diagram" lives on another page than the canvas tools.
        !(
          (self.id === 'newDiagram' && other.group !== 'app') ||
          (other.id === 'newDiagram' && self.group !== 'app')
        ),
    );
  }

  set(id: string, combo: string): void {
    const shortcut = SHORTCUTS.find((entry) => entry.id === id);
    if (!shortcut || !isCombo(combo)) return;
    this.custom.update((custom) => {
      const next = { ...custom };
      if (combo === shortcut.keys) delete next[id];
      else next[id] = combo;
      return next;
    });
    this.store();
  }

  reset(id?: string): void {
    this.custom.update((custom) => {
      if (!id) return {};
      const next = { ...custom };
      delete next[id];
      return next;
    });
    this.store();
  }

  private store(): void {
    try {
      const custom = this.custom();
      if (Object.keys(custom).length)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Private browsing: the choice holds until the page is closed.
    }
  }
}

/** Whether a key press happened while typing (in a field or the code). */
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    !!target.closest(
      'input, textarea, select, [contenteditable="true"], .cm-editor',
    )
  );
}
