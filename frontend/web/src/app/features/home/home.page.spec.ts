import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signedOutMatch } from '../../core/auth/auth.guards';
import { AuthService } from '../../core/auth/auth.service';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ThemeService } from '../../core/theme/theme.service';
import { FakeRenderer } from '../editor/testing';
import { HERO_CODE, HomePage, tokenize } from './home.page';
import { namesIn } from './spec-tokens';

/** The text area of the spec; a test without it has nothing to type in. */
function specField(element: HTMLElement): HTMLTextAreaElement {
  const field = element.querySelector<HTMLTextAreaElement>(
    'fg-spec-editor textarea',
  );
  if (!field) throw new Error('The spec has no text area');
  return field;
}

describe('the homepage', () => {
  let renderer: FakeRenderer;
  let theme: { resolved: ReturnType<typeof signal<'light' | 'dark'>> };

  async function render() {
    renderer = new FakeRenderer();
    theme = { resolved: signal<'light' | 'dark'>('light') };
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        { provide: MermaidRenderer, useValue: renderer },
        { provide: ThemeService, useValue: theme },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return {
      fixture,
      element: fixture.nativeElement as HTMLElement,
    };
  }

  it('says what Freagram is, with one thing to do first', async () => {
    const { element } = await render();
    expect(element.querySelector('h1')?.textContent?.trim()).toBe(
      'Write a diagram, or let your agent draw it',
    );
    const primary = [
      ...element.querySelectorAll<HTMLAnchorElement>('.hero .fg-btn--primary'),
    ];
    expect(primary).toHaveLength(1);
    expect(primary[0].textContent).toContain('Start a diagram');
    expect(primary[0].getAttribute('href')).toBe('/login');
  });

  it('shows the product: the code, and the drawing the app makes of it', async () => {
    const { element } = await render();
    // The very code that is shown is what is drawn.
    expect(renderer.calls).toEqual([
      { code: HERO_CODE, theme: 'blueline', layout: 'elk' },
    ]);
    const code = element.querySelector('.code')?.textContent ?? '';
    for (const line of HERO_CODE.split('\n')) {
      expect(code).toContain(line.trim());
    }
    const drawing = element.querySelector('.canvas__drawing svg');
    expect(drawing?.getAttribute('role')).toBe('img');
    expect(drawing?.getAttribute('aria-label')).toContain('The diagram');
    expect(element.querySelector('.canvas')?.classList).toContain('is-drawn');
  });

  it('shows who else is in the diagram: a person and an agent', async () => {
    const { element } = await render();
    const flags = [...element.querySelectorAll('.cursor__flag')].map((flag) =>
      flag.textContent?.trim(),
    );
    expect(flags).toEqual(['Grace', 'Agent']);
    expect(element.querySelectorAll('.cursor--agent')).toHaveLength(1);
  });

  it('draws again, to match, when the page turns dark', async () => {
    const { fixture } = await render();
    theme.resolved.set('dark');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(renderer.calls.at(-1)).toMatchObject({ theme: 'blueprint' });
  });

  it('still says everything when the drawing cannot be made', async () => {
    renderer = new FakeRenderer();
    const failing = {
      render: () => Promise.reject(new Error('no Mermaid today')),
    };
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        { provide: MermaidRenderer, useValue: failing },
        { provide: ThemeService, useValue: { resolved: signal('light') } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')).not.toBeNull();
    expect(element.querySelector('.canvas')?.classList).not.toContain(
      'is-drawn',
    );
  });

  it('draws again when the visitor changes the code, as a new revision', async () => {
    const { fixture, element } = await render();
    const field = specField(element);
    expect(field.value).toBe(HERO_CODE);
    const revision = () => element.querySelector('.cell__rev')?.textContent;
    expect(revision()).toBe('7');

    const changed = `${HERO_CODE}\n  done --> thanks[Say thanks]`;
    field.value = changed;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    // The coloured copy follows at once; the drawing, once typing has paused.
    expect(element.querySelector('.code')?.textContent).toContain('Say thanks');
    expect(renderer.calls).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 350));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(renderer.calls.at(-1)).toMatchObject({ code: changed });
    expect(revision()).toBe('8');

    // "Reset" is offered only once something was changed, and undoes it.
    const reset = element.querySelector<HTMLButtonElement>('.spec__reset');
    expect(reset?.textContent).toContain('Reset');
    reset?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(field.value).toBe(HERO_CODE);
    expect(revision()).toBe('7');
    expect(element.querySelector('.spec__reset')).toBeNull();
  });

  it('says which line does not draw, and keeps the last drawing', async () => {
    const { fixture, element } = await render();
    const field = specField(element);
    // (The test renderer refuses any code with "oops" in it, on line 2.)
    field.value = 'flowchart LR\n  a -> oops';
    field.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    await fixture.whenStable();
    fixture.detectChanges();
    const problem = element.querySelector('.spec__problem');
    expect(problem?.textContent).toContain('Line 2');
    expect(problem?.textContent).toContain('Parse error');
    // What was drawn before is still there, marked as out of date.
    expect(element.querySelector('.canvas__drawing svg')).not.toBeNull();
    expect(element.querySelector('.canvas')?.classList).toContain('is-stale');
  });

  it('finds the nodes a line of the code is about', () => {
    expect(namesIn('  pay -->|yes| pack[Pack the parcel]')).toEqual([
      'pay',
      'pack',
    ]);
    // Words inside labels are not nodes.
    expect(namesIn('  order[Order placed] --> pay{Payment ok?}')).toEqual([
      'order',
      'pay',
    ]);
  });

  it('gives the command that connects an agent to this very server', async () => {
    const { element } = await render();
    const command = element.querySelector('.terminal__code')?.textContent;
    expect(command).toContain('claude mcp add --transport http freagram');
    expect(command).toContain(`${window.location.origin}/mcp`);
    // A placeholder, never a key.
    expect(command).toContain('Bearer YOUR_API_KEY');
  });

  it('colours the code like the editor does', () => {
    expect(tokenize('  pay -->|yes| pack[Pack the parcel]')).toEqual([
      { kind: 'name', text: '  ' },
      { kind: 'name', text: 'pay' },
      { kind: 'name', text: ' ' },
      { kind: 'operator', text: '-->' },
      { kind: 'string', text: '|yes|' },
      { kind: 'name', text: ' ' },
      { kind: 'name', text: 'pack' },
      { kind: 'bracket', text: '[' },
      { kind: 'name', text: 'Pack' },
      { kind: 'name', text: ' ' },
      { kind: 'name', text: 'the' },
      { kind: 'name', text: ' ' },
      { kind: 'name', text: 'parcel' },
      { kind: 'bracket', text: ']' },
    ]);
    expect(tokenize('flowchart LR')[0]).toEqual({
      kind: 'keyword',
      text: 'flowchart',
    });
    // Nothing of a line is lost.
    for (const line of HERO_CODE.split('\n')) {
      expect(
        tokenize(line)
          .map((token) => token.text)
          .join(''),
      ).toBe(line);
    }
  });

  it('is only there for visitors who are not signed in', () => {
    const signedIn = signal(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isAuthenticated: signedIn } },
      ],
    });
    const matches = () =>
      TestBed.runInInjectionContext(() =>
        signedOutMatch({ path: '' }, [], {} as never),
      );
    expect(matches()).toBe(true);
    signedIn.set(true);
    expect(matches()).toBe(false);
  });
});
