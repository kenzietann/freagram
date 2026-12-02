import { TestBed } from '@angular/core/testing';
import { Shortcuts, comboOf, isCombo, keyLabels } from './shortcuts';

const press = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

describe('keyboard shortcuts', () => {
  beforeEach(() => localStorage.clear());

  it('names a key press by its physical key and modifiers', () => {
    expect(comboOf(press({ key: 'n', code: 'KeyN' }))).toBe('KeyN');
    expect(comboOf(press({ key: 'N', code: 'KeyN', shiftKey: true }))).toBe(
      'Shift+KeyN',
    );
    expect(comboOf(press({ key: '!', code: 'Digit1', shiftKey: true }))).toBe(
      'Shift+Digit1',
    );
    expect(
      comboOf(press({ key: 'Shift', code: 'ShiftLeft', shiftKey: true })),
    ).toBeNull();
  });

  it('works out the key when the event does not say which it was', () => {
    expect(comboOf(press({ key: 'g' }))).toBe('KeyG');
    expect(comboOf(press({ key: '0' }))).toBe('Digit0');
    expect(comboOf(press({ key: '?', shiftKey: true }))).toBe('Shift+Slash');
    expect(comboOf(press({ key: '?' }))).toBe('Shift+Slash');
  });

  it('takes "?" as help on any keyboard layout', () => {
    // French AZERTY: "?" is Shift and the comma key.
    expect(comboOf(press({ key: '?', code: 'KeyM', shiftKey: true }))).toBe(
      'Shift+Slash',
    );
  });

  it('zooms with + and − however they are typed', () => {
    expect(comboOf(press({ key: '+', code: 'Equal', shiftKey: true }))).toBe(
      'Equal',
    );
    expect(comboOf(press({ key: '+', code: 'NumpadAdd' }))).toBe('Equal');
    expect(comboOf(press({ key: '-', code: 'NumpadSubtract' }))).toBe('Minus');
  });

  it('accepts only combinations it can read back', () => {
    expect(isCombo('Mod+Shift+KeyN')).toBe(true);
    expect(isCombo('')).toBe(true);
    expect(isCombo('Hyper+KeyN')).toBe(false);
    expect(isCombo('Shift+')).toBe(false);
    expect(isCombo(42)).toBe(false);
  });

  it('prints keys as they are on the keyboard', () => {
    expect(keyLabels('Shift+Digit4').at(-1)).toBe('4');
    expect(keyLabels('KeyN')).toEqual(['N']);
    expect(keyLabels('BracketRight')).toEqual([']']);
  });

  it('lets a shortcut have other keys, remembers them, and puts them back', () => {
    const shortcuts = TestBed.inject(Shortcuts);
    expect(shortcuts.keys('add')).toBe('KeyN');
    shortcuts.set('add', 'KeyA');
    expect(shortcuts.keys('add')).toBe('KeyA');
    expect(shortcuts.is(press({ key: 'a', code: 'KeyA' }), 'add')).toBe(true);
    expect(shortcuts.is(press({ key: 'n', code: 'KeyN' }), 'add')).toBe(false);
    expect(
      JSON.parse(localStorage.getItem('freagram.shortcuts') ?? '{}'),
    ).toEqual({
      add: 'KeyA',
    });
    shortcuts.reset('add');
    expect(shortcuts.keys('add')).toBe('KeyN');
    expect(localStorage.getItem('freagram.shortcuts')).toBeNull();
  });

  it('can take a shortcut away', () => {
    const shortcuts = TestBed.inject(Shortcuts);
    shortcuts.set('delete', '');
    expect(shortcuts.keys('delete')).toBe('');
    expect(
      shortcuts.is(press({ key: 'Delete', code: 'Delete' }), 'delete'),
    ).toBe(false);
  });

  it('warns about keys that two actions in the same place share', () => {
    const shortcuts = TestBed.inject(Shortcuts);
    shortcuts.set('group', 'KeyN');
    expect(shortcuts.clashes('group', 'KeyN').map((s) => s.id)).toEqual([
      'add',
    ]);
    // "New diagram" is on another page than the canvas tools.
    expect(shortcuts.clashes('add', 'KeyN').map((s) => s.id)).toEqual([
      'group',
    ]);
  });

  it('ignores stored keys it does not understand', () => {
    localStorage.setItem(
      'freagram.shortcuts',
      JSON.stringify({ add: 'Hyper+KeyQ', nope: 'KeyQ', group: 'KeyJ' }),
    );
    const shortcuts = TestBed.inject(Shortcuts);
    expect(shortcuts.keys('add')).toBe('KeyN');
    expect(shortcuts.keys('group')).toBe('KeyJ');
  });
});
