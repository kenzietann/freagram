import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { UserDto } from '@freagram/shared';
import { AssistantError, DiagramAssistant } from '../../core/ai/assistant';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/ui/toast';
import { AiSection } from './ai.section';

const KEY = 'sk-ant-api03-test-key-not-a-real-one-0000000000AAAA';

const user: UserDto = {
  id: 'u1',
  email: 'ada@example.test',
  name: 'Ada',
  username: null,
  hasPassword: false,
  emailVerified: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Stands in for Anthropic: says whether a key works. */
class FakeAssistant {
  readonly checks: Array<{ key: string; model: string }> = [];
  outcome: () => Promise<string> = () => Promise.resolve('Claude Sonnet 5.5');

  ask(): Promise<never> {
    return Promise.reject(new Error('not used here'));
  }
  check(key: string, model: string): Promise<string> {
    this.checks.push({ key, model });
    return this.outcome();
  }
}

describe('AiSection', () => {
  let fixture: ComponentFixture<AiSection>;
  let element: HTMLElement;
  let assistant: FakeAssistant;
  let backend: HttpTestingController;
  let toasts: ToastService;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function render() {
    assistant = new FakeAssistant();
    await TestBed.configureTestingModule({
      imports: [AiSection],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: signal(user) } },
        { provide: DiagramAssistant, useValue: assistant },
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(AiSection);
    element = fixture.nativeElement as HTMLElement;
    await settle();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    // Whatever was done on this page, Freagram's server heard nothing of it.
    backend.verify();
    localStorage.clear();
  });

  const keyField = () =>
    element.querySelector<HTMLInputElement>('#ai-key') as HTMLInputElement;
  const button = (label: string) => {
    const found = [
      ...element.querySelectorAll<HTMLButtonElement>('button'),
    ].find((candidate) => candidate.textContent?.trim() === label);
    if (!found) throw new Error(`no button "${label}"`);
    return found;
  };
  const typeKey = async (value: string) => {
    keyField().value = value;
    keyField().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const submit = async () => {
    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();
  };
  const status = () =>
    element.querySelector('.check')?.textContent?.trim() ?? '';
  const stored = () => localStorage.getItem('freagram.ai.key.u1');
  const radio = (value: string) =>
    element.querySelector<HTMLInputElement>(
      `input[name="ai-model"][value="${value}"]`,
    ) as HTMLInputElement;

  it('starts without a key, and says where a key is kept and where it goes', async () => {
    await render();
    expect(element.querySelector('.saved')).toBeNull();
    expect(button('Save key').disabled).toBe(true);
    const facts = (element.querySelector('.facts')?.textContent ?? '').replace(
      /\s+/g,
      ' ',
    );
    expect(facts).toContain('stored in this browser only');
    expect(facts).toContain("never sent to Freagram's servers");
    expect(facts).toContain('api.anthropic.com');
    expect(facts).toContain('Anyone who can use this browser profile');
  });

  it('asks for the key in a field that does not show it, and that browsers do not complete', async () => {
    await render();
    expect(keyField().type).toBe('password');
    expect(keyField().getAttribute('autocomplete')).toBe('off');
    expect(keyField().getAttribute('spellcheck')).toBe('false');
    expect(
      element.querySelector('label[for="ai-key"]')?.textContent?.trim(),
    ).toBe('API key');
    const link = element.querySelector<HTMLAnchorElement>(
      '#ai-key-hint a',
    ) as HTMLAnchorElement;
    expect(link.href).toBe('https://platform.claude.com/settings/keys');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('saves the key in this browser, shows only its ends, and checks it at once', async () => {
    await render();
    const success = vi.spyOn(toasts, 'success');
    await typeKey(KEY);
    await submit();

    expect(stored()).toBe(KEY);
    expect(success).toHaveBeenCalledWith('Key saved in this browser');
    // The field is empty again, and the key is nowhere on the page.
    expect(keyField().value).toBe('');
    expect(element.textContent).not.toContain(KEY);
    expect(element.querySelector('.saved code')?.textContent).toBe(
      'sk-ant-…AAAA',
    );
    expect(assistant.checks).toEqual([
      { key: KEY, model: 'claude-sonnet-5-5' },
    ]);
    expect(status()).toBe('The key works, and can use Claude Sonnet 5.5.');
    expect(element.querySelector('.check')?.getAttribute('role')).toBe(
      'status',
    );
    expect(
      element.querySelector('label[for="ai-key"]')?.textContent?.trim(),
    ).toBe('Replace it with another key');
  });

  it('does not save what cannot be a key, and says why next to the field', async () => {
    await render();
    await typeKey('two words');
    await submit();
    expect(stored()).toBeNull();
    const error = element.querySelector('#ai-key-error');
    expect(error?.textContent).toContain('no spaces');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(keyField().getAttribute('aria-invalid')).toBe('true');
    expect(keyField().getAttribute('aria-describedby')).toBe(
      'ai-key-hint ai-key-error',
    );
    expect(assistant.checks).toEqual([]);

    // Typing again takes the complaint away.
    await typeKey(KEY);
    expect(element.querySelector('#ai-key-error')).toBeNull();
  });

  it('says so when Anthropic does not accept the key', async () => {
    await render();
    assistant.outcome = () =>
      Promise.reject(
        new AssistantError('key', 'Anthropic did not accept this API key.'),
      );
    await typeKey(KEY);
    await submit();
    expect(status()).toBe('Anthropic did not accept this API key.');
    expect(element.querySelector('.check')?.getAttribute('data-state')).toBe(
      'failed',
    );
    // It is kept all the same: the person may be offline, or may fix it.
    expect(stored()).toBe(KEY);
  });

  it('checks a saved key again when asked, showing that it is busy', async () => {
    localStorage.setItem('freagram.ai.key.u1', KEY);
    await render();
    let finish: (name: string) => void = () => undefined;
    assistant.outcome = () =>
      new Promise<string>((resolve) => (finish = resolve));

    button('Check key').click();
    await settle();
    expect(status()).toBe('Asking Anthropic…');
    expect(button('Check key').disabled).toBe(true);

    finish('Claude Sonnet 5.5');
    await settle();
    expect(status()).toContain('The key works');
    expect(button('Check key').disabled).toBe(false);
  });

  it('shows nothing about a key that has been removed since it was checked', async () => {
    localStorage.setItem('freagram.ai.key.u1', KEY);
    await render();
    let finish: (name: string) => void = () => undefined;
    assistant.outcome = () =>
      new Promise<string>((resolve) => (finish = resolve));
    button('Check key').click();
    await settle();
    button('Remove key').click();
    await settle();

    // The answer about the old key arrives after it is gone.
    finish('Claude Sonnet 5.5');
    await settle();
    expect(status()).toBe('');
    expect(element.querySelector('.saved')).toBeNull();
  });

  it('removes the key from this browser', async () => {
    localStorage.setItem('freagram.ai.key.u1', KEY);
    await render();
    const success = vi.spyOn(toasts, 'success');
    button('Remove key').click();
    await settle();
    expect(stored()).toBeNull();
    expect(element.querySelector('.saved')).toBeNull();
    expect(success).toHaveBeenCalledWith('Key removed from this browser');
  });

  it('offers the models, Claude Sonnet 5.5 chosen until another is', async () => {
    await render();
    const names = [
      ...element.querySelectorAll('fieldset:not(.providers) .model__name'),
    ].map((name) => name.textContent?.replace(/\s+/g, ' ').trim());
    expect(names).toEqual([
      'Claude Sonnet 5.5 Default',
      'Claude Opus 5.5',
      'Claude Haiku 5.5',
      'Claude Fable 5.2',
      'Another model',
    ]);
    expect(radio('claude-sonnet-5-5').checked).toBe(true);

    radio('claude-haiku-5-5').click();
    await settle();
    expect(localStorage.getItem('freagram.ai.model')).toBe('claude-haiku-5-5');
    expect(radio('claude-haiku-5-5').checked).toBe(true);
    expect(radio('claude-haiku-5-5').closest('.model')?.classList).toContain(
      'is-selected',
    );
  });

  it('offers other providers, each with its own key and models', async () => {
    await render();
    const providers = [
      ...element.querySelectorAll('.providers .model__name'),
    ].map((name) => name.textContent?.trim());
    expect(providers).toEqual([
      'Anthropic',
      'OpenAI',
      'Google Gemini',
      'xAI Grok',
      'Mistral',
      'DeepSeek',
      'Groq',
      'OpenRouter',
    ]);

    element
      .querySelector<HTMLInputElement>(
        'input[name="ai-provider"][value="mistral"]',
      )
      ?.click();
    await settle();
    expect(localStorage.getItem('freagram.ai.provider')).toBe('mistral');
    expect(element.querySelector('#ai-key-title')?.textContent).toContain(
      'Your Mistral API key',
    );
    expect(radio('mistral-medium-latest').checked).toBe(true);
    expect(
      element.querySelector<HTMLInputElement>('#ai-key')?.placeholder,
    ).toBe('…');
  });

  it('takes any other model id, and refuses what cannot be one', async () => {
    await render();
    radio('other').click();
    await settle();
    const field = element.querySelector<HTMLInputElement>(
      '#ai-model-id',
    ) as HTMLInputElement;
    expect(field).not.toBeNull();
    // Nothing is chosen until an id is given.
    expect(localStorage.getItem('freagram.ai.model')).toBeNull();

    field.value = 'not a model';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(element.querySelector('#ai-model-error')?.textContent).toContain(
      'one word',
    );
    expect(localStorage.getItem('freagram.ai.model')).toBeNull();

    field.value = 'claude-next-9';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(localStorage.getItem('freagram.ai.model')).toBe('claude-next-9');
    expect(element.querySelector('#ai-model-error')).toBeNull();
    expect(radio('other').checked).toBe(true);
  });

  it('shows a model id that was chosen before as "another model"', async () => {
    localStorage.setItem('freagram.ai.model', 'claude-next-9');
    await render();
    expect(radio('other').checked).toBe(true);
    expect(element.querySelector<HTMLInputElement>('#ai-model-id')?.value).toBe(
      'claude-next-9',
    );
  });

  it('checks the key against the model that is chosen', async () => {
    localStorage.setItem('freagram.ai.key.u1', KEY);
    localStorage.setItem('freagram.ai.model', 'claude-opus-5-5');
    await render();
    assistant.outcome = () => Promise.resolve('Claude Opus 5.5');
    button('Check key').click();
    await settle();
    expect(assistant.checks).toEqual([{ key: KEY, model: 'claude-opus-5-5' }]);
    expect(status()).toBe('The key works, and can use Claude Opus 5.5.');

    // Another model: what was found out about the last one says nothing.
    radio('claude-haiku-5-5').click();
    await settle();
    expect(status()).toBe('');
  });
});
