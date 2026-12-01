import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { CodeDiff } from './code-diff';

const text = (...lines: string[]) => lines.join('\n') + '\n';

describe('CodeDiff', () => {
  let fixture: ComponentFixture<CodeDiff>;
  let element: HTMLElement;

  async function render(before: string, after: string) {
    await TestBed.configureTestingModule({
      imports: [CodeDiff],
    }).compileComponents();
    fixture = TestBed.createComponent(CodeDiff);
    fixture.componentRef.setInput('before', before);
    fixture.componentRef.setInput('after', after);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** The rows as they read: old number, new number, mark, text. */
  const rows = () =>
    [...element.querySelectorAll('.rows > li')].map((row) => {
      if (row.classList.contains('fold')) return row.textContent?.trim();
      const [before, after] = [...row.querySelectorAll('.number')].map(
        (number) => number.textContent?.trim() || '·',
      );
      const mark = row.querySelector('.mark')?.textContent?.trim() || ' ';
      return `${before} ${after} ${mark} ${row.querySelector('.text')?.textContent}`;
    });

  it('shows what goes and what comes, with the lines around it', async () => {
    await render(
      text('flowchart TD', '  A[Start] --> B', '  B --> C'),
      text('flowchart TD', '  A[Begin] --> B', '  B --> C', '  C --> D'),
    );
    expect(rows()).toEqual([
      '1 1   flowchart TD',
      '2 · −   A[Start] --> B',
      '· 2 +   A[Begin] --> B',
      '3 3     B --> C',
      '· 4 +   C --> D',
    ]);
    expect(
      [...element.querySelectorAll('.row')].map((row) =>
        row.getAttribute('data-type'),
      ),
    ).toEqual(['same', 'removed', 'added', 'same', 'added']);
  });

  it('does not leave it to colour to tell the lines apart', async () => {
    await render(text('a', 'b'), text('a', 'c'));
    const [, removed, added] = [...element.querySelectorAll('.row')];
    // A mark to see, and a word to hear.
    expect(removed.querySelector('.mark')?.textContent).toBe('−');
    expect(removed.querySelector('.fg-visually-hidden')?.textContent).toContain(
      'Removed',
    );
    expect(added.querySelector('.mark')?.textContent).toBe('+');
    expect(added.querySelector('.fg-visually-hidden')?.textContent).toContain(
      'Added',
    );
    // Line numbers and marks are not read out one by one.
    expect(added.querySelector('.number')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(added.querySelector('.mark')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('can be reached and scrolled with the keyboard, and says what it holds', async () => {
    await render(text('a', 'b'), text('a', 'c', 'd'));
    const region = element.querySelector('.diff');
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('tabindex')).toBe('0');
    expect(region?.getAttribute('aria-label')).toBe(
      'Changes to the code: 2 lines added, 1 line removed',
    );
    expect(fixture.componentInstance.stats()).toEqual({ added: 2, removed: 1 });
  });

  it('folds long stretches without changes, and unfolds them when asked', async () => {
    const before = Array.from(
      { length: 20 },
      (_, index) => `line ${index + 1}`,
    );
    const after = [...before];
    after[9] = 'changed';
    await render(text(...before), text(...after));
    expect(rows()).toEqual([
      'Show 6 unchanged lines',
      '7 7   line 7',
      '8 8   line 8',
      '9 9   line 9',
      '10 · − line 10',
      '· 10 + changed',
      '11 11   line 11',
      '12 12   line 12',
      '13 13   line 13',
      'Show 7 unchanged lines',
    ]);

    document.body.appendChild(element);
    const fold = element.querySelector<HTMLButtonElement>(
      '.fold__button',
    ) as HTMLButtonElement;
    fold.focus();
    fold.click();
    fixture.detectChanges();
    // The button is replaced by what it hid; the focus stays in the diff.
    expect(document.activeElement).toBe(element.querySelector('.diff'));
    element.remove();
    expect(rows().slice(0, 3)).toEqual([
      '1 1   line 1',
      '2 2   line 2',
      '3 3   line 3',
    ]);
    // The other fold stays as it was.
    expect(rows().at(-1)).toBe('Show 7 unchanged lines');
  });

  it('keeps indentation and empty lines as they are written', async () => {
    await render(text('a'), text('a', '', '    deep'));
    const texts = [...element.querySelectorAll('.text')].map(
      (line) => line.textContent,
    );
    // (An empty line holds a space, so that it has a height.)
    expect(texts).toEqual(['a', ' ', '    deep']);
  });

  it('follows the texts it is given', async () => {
    await render(text('a'), text('b'));
    fixture.componentRef.setInput('before', text('b'));
    fixture.detectChanges();
    // (One line that did not change is shown, not folded.)
    expect(rows()).toEqual(['1 1   b']);
    fixture.componentRef.setInput('after', '');
    fixture.componentRef.setInput('before', '');
    fixture.detectChanges();
    expect(element.querySelector('.empty')?.textContent).toContain('empty');
  });
});
