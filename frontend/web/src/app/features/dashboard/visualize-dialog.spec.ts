import { DialogRef } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AssistantError, DiagramAssistant } from '../../core/ai/assistant';
import {
  FakeAssistant,
  TEST_AI_KEY,
  aDiagramReply,
  aMessageReply,
} from '../../core/ai/testing';
import { AuthService } from '../../core/auth/auth.service';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { FakeRenderer } from '../editor/testing';
import { VisualizeDialog } from './visualize-dialog';

const FLOW = 'flowchart TD\n  A[Plan] --> B[Ship]\n';
const MIND = 'mindmap\n  root((Launch))\n    Plan\n    Ship\n';
const BROKEN = 'pie\n  oops\n';
const FIXED = 'pie\n  "Plan" : 1\n  "Ship" : 1\n';

describe('VisualizeDialog', () => {
  let fixture: ComponentFixture<VisualizeDialog>;
  let element: HTMLElement;
  let claude: FakeAssistant;
  let close: ReturnType<typeof vi.fn>;

  const settle = async () => {
    for (let round = 0; round < 6; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };

  const type = (text: string) => {
    const field = element.querySelector('textarea') as HTMLTextAreaElement;
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const button = (label: string) =>
    [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    ) as HTMLButtonElement;

  function setUp(withKey = true) {
    localStorage.clear();
    if (withKey) localStorage.setItem('freagram.ai.key.u1', TEST_AI_KEY);
    claude = new FakeAssistant();
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [VisualizeDialog],
      providers: [
        provideRouter([]),
        { provide: DialogRef, useValue: { close } },
        { provide: MermaidRenderer, useValue: new FakeRenderer() },
        { provide: DiagramAssistant, useValue: claude },
        { provide: AuthService, useValue: { user: signal({ id: 'u1' }) } },
      ],
    });
    fixture = TestBed.createComponent(VisualizeDialog);
    element = fixture.nativeElement;
    fixture.detectChanges();
  }

  it('cannot draw nothing', () => {
    setUp();
    expect(button('Draw it').disabled).toBe(true);
    type('   ');
    expect(button('Draw it').disabled).toBe(true);
  });

  it('says how to add a key when there is none, and asks nobody', async () => {
    setUp(false);
    type('We plan, then we ship.');
    button('Draw it').click();
    await settle();
    expect(element.textContent).toContain(
      'Add your Anthropic API key in Settings to use the assistant.',
    );
    expect(element.querySelector('a[href="/settings/ai"]')).not.toBeNull();
    expect(claude.asked).toHaveLength(0);
  });

  it('draws the text four ways at once and opens the one picked', async () => {
    setUp();
    claude.willAnswer(
      aDiagramReply(FLOW),
      aDiagramReply(MIND),
      aMessageReply('A timeline does not suit this text.'),
      aDiagramReply(BROKEN),
      aDiagramReply(FIXED),
    );
    type('Launch plan. We plan, then we ship.');
    button('Draw it').click();
    await settle();

    // One question per kind, each with the person's text and key.
    expect(claude.asked.slice(0, 4).map((ask) => ask.prompt)).toEqual([
      expect.stringContaining('into a flowchart'),
      expect.stringContaining('into a mindmap'),
      expect.stringContaining('into a timeline'),
      expect.stringContaining('the kind of Mermaid diagram that explains'),
    ]);
    for (const ask of claude.asked.slice(0, 4)) {
      expect(ask.prompt).toContain('Launch plan. We plan, then we ship.');
      expect(ask.key).toBe(TEST_AI_KEY);
      expect(ask.code).toBe('');
    }
    // The one that did not draw got one chance to put it right.
    expect(claude.asked[4]).toMatchObject({ code: BROKEN });
    expect(claude.asked[4].error?.message).toContain('Parse error');

    expect(element.textContent).toContain(
      'A timeline does not suit this text.',
    );
    const picks = element.querySelectorAll('.candidate__pick');
    expect(picks).toHaveLength(3);

    (picks[1] as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledWith({ title: 'Launch plan', code: MIND });
  });

  it('shows what went wrong with the key on each card', async () => {
    setUp();
    claude.willAnswer(
      new AssistantError('key', 'Anthropic did not accept this API key.'),
    );
    type('Some notes');
    button('Draw it').click();
    await settle();
    expect(element.querySelectorAll('.candidate__body--failed')).toHaveLength(
      4,
    );
    expect(element.textContent).toContain(
      'Anthropic did not accept this API key.',
    );
  });

  it('goes back to the text, as it was', async () => {
    setUp();
    claude.willAnswer(aDiagramReply(FLOW));
    type('Keep me');
    button('Draw it').click();
    await settle();
    button('Change the text').click();
    fixture.detectChanges();
    expect(
      (element.querySelector('textarea') as HTMLTextAreaElement).value,
    ).toBe('Keep me');
  });
});
