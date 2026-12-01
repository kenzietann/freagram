import { TestBed } from '@angular/core/testing';
import {
  type Command,
  CommandPalette,
  CommandRegistry,
  matches,
  shortcut,
} from './command-palette';

describe('the command palette', () => {
  let registry: CommandRegistry;
  let palette: CommandPalette;
  let ran: string[];

  const command = (group: string, label: string, keys?: string): Command => ({
    id: `${group}:${label}`,
    group,
    label,
    run: () => ran.push(label),
    ...(keys && { keys }),
  });

  beforeEach(() => {
    ran = [];
    TestBed.configureTestingModule({});
    registry = TestBed.inject(CommandRegistry);
    palette = TestBed.inject(CommandPalette);
    registry.provide(() => [
      command('Go to', 'All diagrams'),
      command('Go to', 'Settings'),
      command('View', 'Zoom in', '+'),
      command('View', 'Zoom out', '−'),
      command('Export', 'Export as PNG'),
    ]);
  });

  afterEach(() => {
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const settle = async () => {
    TestBed.tick();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  };
  const dialog = () =>
    document.querySelector<HTMLElement>('fg-command-palette');
  const input = () =>
    dialog()?.querySelector<HTMLInputElement>(
      '#palette-input',
    ) as HTMLInputElement;
  const options = () => [
    ...(dialog()?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
  ];
  const labels = () =>
    options().map((option) =>
      option.querySelector('.option__label')?.textContent?.trim(),
    );
  const selected = () =>
    options()
      .find((option) => option.getAttribute('aria-selected') === 'true')
      ?.querySelector('.option__label')
      ?.textContent?.trim();
  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const press = async (key: string) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    });
    input().dispatchEvent(event);
    await settle();
    return event;
  };
  const shortcutKey = (init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      cancelable: true,
      ...init,
    });

  describe('finding a command', () => {
    it('takes every word typed, in the name or in where it belongs', () => {
      const zoom = command('View', 'Zoom in');
      expect(matches(zoom, '')).toBe(true);
      expect(matches(zoom, 'zoo')).toBe(true);
      expect(matches(zoom, 'IN zoom')).toBe(true);
      expect(matches(zoom, 'view in')).toBe(true);
      expect(matches(zoom, 'zoom out')).toBe(false);
    });

    it('writes a shortcut for the keyboard at hand', () => {
      expect(['Ctrl S', '⌘ S']).toContain(shortcut('S'));
      expect(['Ctrl Shift Z', '⌘ ⇧ Z']).toContain(shortcut('Z', true));
    });
  });

  describe('what is on offer', () => {
    it('comes from whatever is on screen, for as long as it is', () => {
      const remove = registry.provide(() => [command('Diagram', 'Share…')]);
      expect(registry.commands().map((entry) => entry.label)).toEqual([
        'All diagrams',
        'Settings',
        'Zoom in',
        'Zoom out',
        'Export as PNG',
        'Share…',
      ]);
      remove();
      expect(registry.commands()).toHaveLength(5);
    });

    it('is read when the palette opens, so it can depend on the moment', async () => {
      let editable = false;
      registry.provide(() =>
        editable ? [command('Diagram', 'Save now')] : [],
      );
      expect(registry.commands()).toHaveLength(5);
      editable = true;
      palette.open();
      await settle();
      expect(labels()).toContain('Save now');
    });
  });

  it('opens with Ctrl or ⌘ + K, and closes with it again', async () => {
    const opening = shortcutKey();
    expect(palette.handleKey(opening)).toBe(true);
    expect(opening.defaultPrevented).toBe(true);
    await settle();
    expect(dialog()).not.toBeNull();
    expect(palette.isOpen).toBe(true);

    palette.handleKey(shortcutKey({ ctrlKey: false, metaKey: true }));
    await settle();
    expect(dialog()).toBeNull();
    expect(palette.isOpen).toBe(false);
  });

  it('leaves other keys, and K with other modifiers, alone', () => {
    for (const init of [
      { key: 'k', ctrlKey: false },
      { key: 'k', altKey: true },
      { key: 'k', shiftKey: true },
      { key: 'j' },
    ]) {
      const event = shortcutKey(init);
      expect(palette.handleKey(event)).toBe(false);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(palette.isOpen).toBe(false);
  });

  it('is a labelled dialog with a field that owns the list', async () => {
    palette.open();
    await settle();
    expect(
      dialog()?.closest('[role="dialog"]')?.getAttribute('aria-labelledby'),
    ).toBe('palette-title');
    expect(document.activeElement).toBe(input());
    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-controls')).toBe('palette-list');
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(dialog()?.querySelector('#palette-list')?.getAttribute('role')).toBe(
      'listbox',
    );
    // The first command is the one Enter would run, and the field says so.
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[0].id);
    expect(selected()).toBe('All diagrams');
    // Shortcuts are shown next to what they do.
    expect(
      options()[2].querySelector('.option__keys')?.textContent?.trim(),
    ).toBe('+');
  });

  it('narrows the list as one types, and says so when nothing is left', async () => {
    palette.open();
    await settle();
    await type('zoom');
    expect(labels()).toEqual(['Zoom in', 'Zoom out']);
    expect(selected()).toBe('Zoom in');

    await type('no such thing');
    expect(labels()).toEqual([]);
    expect(input().getAttribute('aria-activedescendant')).toBeNull();
    const empty = dialog()?.querySelector('.empty');
    expect(empty?.textContent).toContain('No command matches “no such thing”');
    expect(empty?.getAttribute('role')).toBe('status');
  });

  it('moves through the list with the arrow keys, round and round', async () => {
    palette.open();
    await settle();
    await press('ArrowDown');
    expect(selected()).toBe('Settings');
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[1].id);
    await press('ArrowUp');
    await press('ArrowUp');
    expect(selected()).toBe('Export as PNG');
    await press('ArrowDown');
    expect(selected()).toBe('All diagrams');
    await press('End');
    expect(selected()).toBe('Export as PNG');
    const home = await press('Home');
    expect(selected()).toBe('All diagrams');
    // (The caret stays put: these keys are for the list.)
    expect(home.defaultPrevented).toBe(true);
  });

  it('runs the highlighted command on Enter, once the palette has closed', async () => {
    palette.open();
    await settle();
    await type('png');
    await press('Enter');
    expect(dialog()).toBeNull();
    expect(ran).toEqual(['Export as PNG']);
  });

  it('runs a command that is clicked', async () => {
    palette.open();
    await settle();
    options()[1].click();
    await settle();
    expect(ran).toEqual(['Settings']);
    expect(palette.isOpen).toBe(false);
  });

  it('does nothing on Enter when nothing matches', async () => {
    palette.open();
    await settle();
    await type('zzz');
    await press('Enter');
    expect(ran).toEqual([]);
    expect(dialog()).not.toBeNull();
  });

  it('opens only once', async () => {
    palette.open();
    palette.open();
    await settle();
    expect(document.querySelectorAll('fg-command-palette')).toHaveLength(1);
  });
});
