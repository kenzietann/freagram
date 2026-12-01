import { OverlayContainer } from '@angular/cdk/overlay';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { CollabUser } from '@freagram/shared';
import { aCollabUser } from '../../core/collab/testing';
import { Presence } from './presence';

describe('Presence', () => {
  let fixture: ComponentFixture<Presence>;
  let element: HTMLElement;
  let overlay: HTMLElement;

  const people = (...names: string[]): CollabUser[] =>
    names.map((name, index) =>
      aCollabUser({ id: `u${index + 2}`, name, canEdit: index !== 1 }),
    );
  const button = () => element.querySelector<HTMLButtonElement>('.faces');

  async function render(present: CollabUser[]) {
    await TestBed.configureTestingModule({
      imports: [Presence],
    }).compileComponents();
    fixture = TestBed.createComponent(Presence);
    fixture.componentRef.setInput('people', present);
    element = fixture.nativeElement as HTMLElement;
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
    await fixture.whenStable();
  }

  it('shows nothing while nobody else is here', async () => {
    await render([]);
    expect(element.textContent?.trim()).toBe('');
    expect(button()).toBeNull();
  });

  it('shows a face for each person, ringed in their cursor colour', async () => {
    const present = people('Grace Hopper', 'Alan Turing');
    await render(present);

    const faces = [...element.querySelectorAll<HTMLElement>('.faces__face')];
    expect(
      faces.map((face) =>
        face.querySelector('[data-initials]')?.getAttribute('data-initials'),
      ),
    ).toEqual(['GH', 'AT']);
    expect(faces[0].style.getPropertyValue('--_ring')).toBe(present[0].color);
    expect(element.querySelector('.faces__more')).toBeNull();
  });

  it.each([
    [['Grace Hopper'], 'Grace Hopper is also here'],
    [
      ['Grace Hopper', 'Alan Turing'],
      'Grace Hopper and Alan Turing are also here',
    ],
    [['A', 'B', 'C', 'D', 'E'], '5 other people are here'],
  ])('names who is here for assistive technology: %j', async (names, label) => {
    await render(people(...names));
    expect(button()?.getAttribute('aria-label')).toBe(label);
  });

  it('folds a crowd into "+N"', async () => {
    await render(people('A', 'B', 'C', 'D', 'E'));
    expect(element.querySelectorAll('.faces__face')).toHaveLength(3);
    expect(element.querySelector('.faces__more')?.textContent?.trim()).toBe(
      '+2',
    );
  });

  it('opens the full list, saying who is editing and who is watching', async () => {
    await render(people('Grace Hopper', 'Alan Turing', 'Ada Byron', 'Kay'));
    expect(button()?.getAttribute('aria-expanded')).toBe('false');

    button()?.click();
    await fixture.whenStable();

    expect(button()?.getAttribute('aria-expanded')).toBe('true');
    const list = overlay.querySelector('#presence-list');
    expect(list?.getAttribute('aria-label')).toBe('Also in this diagram');
    expect(
      [...overlay.querySelectorAll('.list__person')].map((row) =>
        [
          row.querySelector('.list__name')?.textContent?.trim(),
          row.querySelector('.list__role')?.textContent?.trim(),
        ].join(': '),
      ),
    ).toEqual([
      'Grace Hopper: Editing',
      'Alan Turing: Viewing',
      'Ada Byron: Editing',
      'Kay: Editing',
    ]);
  });

  it('closes the list on Escape and on a click elsewhere', async () => {
    await render(people('Grace Hopper'));
    button()?.click();
    await fixture.whenStable();
    expect(overlay.querySelector('#presence-list')).not.toBeNull();

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(overlay.querySelector('#presence-list')).toBeNull();

    button()?.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(overlay.querySelector('#presence-list')).toBeNull();
    expect(button()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('follows people coming and going', async () => {
    await render(people('Grace Hopper'));
    fixture.componentRef.setInput('people', people('Grace Hopper', 'Kay'));
    await fixture.whenStable();
    expect(element.querySelectorAll('.faces__face')).toHaveLength(2);

    fixture.componentRef.setInput('people', []);
    await fixture.whenStable();
    expect(button()).toBeNull();
  });
});
