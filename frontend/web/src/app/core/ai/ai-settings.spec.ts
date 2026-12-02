import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { UserDto } from '@freagram/shared';
import { AuthService } from '../auth/auth.service';
import {
  AI_MODELS,
  AiSettings,
  DEFAULT_AI_MODEL,
  keyProblem,
  maskKey,
  modelLabel,
} from './ai-settings';

const KEY = 'sk-ant-api03-test-key-not-a-real-one-0000000000AAAA';

const aUser = (id: string): UserDto => ({
  id,
  email: `${id}@example.test`,
  name: id,
  username: null,
  hasPassword: false,
  emailVerified: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('AiSettings', () => {
  const user = signal<UserDto | null>(aUser('u1'));
  let settings: AiSettings;
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    user.set(aUser('u1'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user } },
      ],
    });
    settings = TestBed.inject(AiSettings);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Nothing in here may ever talk to Freagram's server.
    backend.verify();
    localStorage.clear();
  });

  it('has no key to begin with, and Claude Sonnet 5.5 as its model', () => {
    expect(settings.key()).toBeNull();
    expect(settings.hasKey()).toBe(false);
    expect(settings.maskedKey()).toBeNull();
    expect(DEFAULT_AI_MODEL).toBe('claude-sonnet-5-5');
    expect(settings.model()).toBe('claude-sonnet-5-5');
    expect(settings.modelLabel()).toBe('Claude Sonnet 5.5');
  });

  it('keeps the key in this browser, and nowhere else', () => {
    expect(settings.setKey(`  ${KEY}\n`)).toBe(true);
    expect(settings.key()).toBe(KEY);
    expect(settings.hasKey()).toBe(true);
    expect(localStorage.getItem('freagram.ai.key.u1')).toBe(KEY);
    expect(document.cookie).not.toContain(KEY);
    expect(sessionStorage.length).toBe(0);
    // (`backend.verify()` in afterEach: no request was made.)
  });

  it('shows no more of the key than it takes to recognise it', () => {
    settings.setKey(KEY);
    expect(settings.maskedKey()).toBe('sk-ant-…AAAA');
    expect(maskKey('some-other-kind-of-key-1234')).toBe('som…1234');
  });

  it('forgets the key when asked to', () => {
    settings.setKey(KEY);
    settings.removeKey();
    expect(settings.key()).toBeNull();
    expect(localStorage.getItem('freagram.ai.key.u1')).toBeNull();
  });

  it('does not hand one person’s key to the next person who signs in here', () => {
    settings.setKey(KEY);
    user.set(aUser('u2'));
    expect(settings.key()).toBeNull();
    settings.setKey(`${KEY}-second`);

    user.set(aUser('u1'));
    expect(settings.key()).toBe(KEY);
    user.set(null);
    expect(settings.key()).toBeNull();
    expect(settings.setKey(KEY)).toBe(false);
  });

  it('refuses what cannot be a key, saying why', () => {
    expect(keyProblem('')).toBe('Paste your API key.');
    expect(keyProblem('   ')).toBe('Paste your API key.');
    expect(keyProblem('sk-ant two words here and more')).toMatch(/no spaces/);
    expect(keyProblem('short')).toMatch(/does not look like/);
    expect(keyProblem(KEY)).toBeNull();
    expect(settings.setKey('short')).toBe(false);
    expect(settings.key()).toBeNull();
  });

  it('remembers the chosen model, one of those offered or any other', () => {
    expect(settings.setModel('claude-opus-5-5')).toBe(true);
    expect(settings.model()).toBe('claude-opus-5-5');
    expect(settings.modelLabel()).toBe('Claude Opus 5.5');
    expect(localStorage.getItem('freagram.ai.model')).toBe('claude-opus-5-5');

    expect(settings.setModel('claude-next-9')).toBe(true);
    expect(settings.model()).toBe('claude-next-9');
    expect(settings.modelLabel()).toBe('claude-next-9');
    expect(modelLabel('claude-haiku-5-5')).toBe('Claude Haiku 5.5');

    // Back to the default: nothing needs to be stored for that.
    settings.setModel(DEFAULT_AI_MODEL);
    expect(localStorage.getItem('freagram.ai.model')).toBeNull();
  });

  it('refuses a model id that cannot be one, and ignores one in storage', () => {
    expect(settings.setModel('')).toBe(false);
    expect(settings.setModel('two words')).toBe(false);
    expect(settings.setModel('<script>')).toBe(false);
    localStorage.setItem('freagram.ai.model', 'not a model id');
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'freagram.ai.model' }),
    );
    expect(settings.model()).toBe(DEFAULT_AI_MODEL);
  });

  it('follows what another tab saves or removes', () => {
    localStorage.setItem('freagram.ai.key.u1', KEY);
    localStorage.setItem('freagram.ai.model', 'claude-haiku-5-5');
    // (Reading does not look again until it is told something changed.)
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'freagram.ai.key.u1' }),
    );
    expect(settings.key()).toBe(KEY);
    expect(settings.model()).toBe('claude-haiku-5-5');

    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(settings.key()).toBeNull();
  });

  it('offers the current models by name, the default among them', () => {
    expect(AI_MODELS.map((model) => model.id)).toEqual([
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-haiku-5-5',
      'claude-fable-5-2',
    ]);
    expect(AI_MODELS.some((model) => model.id === DEFAULT_AI_MODEL)).toBe(true);
  });

  it('works without storage: nothing is kept, and nothing breaks', () => {
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });
    expect(settings.setKey(KEY)).toBe(false);
    expect(settings.setModel('claude-opus-5-5')).toBe(false);
    expect(settings.key()).toBeNull();
    setItem.mockRestore();
  });
});
