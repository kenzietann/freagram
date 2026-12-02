import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { msg } from '../i18n/i18n.service';
import {
  type AiModel,
  type AiProvider,
  type AiProviderId,
  DEFAULT_AI_PROVIDER,
  AI_PROVIDERS,
  aiProvider,
  isAiProvider,
} from './ai-providers';

export type { AiModel } from './ai-providers';

/** The models of the provider people start with (Anthropic). */
export const AI_MODELS: readonly AiModel[] = aiProvider('anthropic').models;
export const DEFAULT_AI_MODEL = AI_MODELS[0].id;

/**
 * Where the key is kept: one per provider and per signed-in person, in this
 * browser. (Anthropic's keep the names they had before there were others.)
 */
const PROVIDER_KEY = 'freagram.ai.provider';
function keyPrefix(provider: AiProviderId): string {
  return provider === 'anthropic'
    ? 'freagram.ai.key.'
    : `freagram.ai.${provider}.key.`;
}
function modelKey(provider: AiProviderId): string {
  return provider === 'anthropic'
    ? 'freagram.ai.model'
    : `freagram.ai.${provider}.model`;
}

/** What a model id may look like (`claude-sonnet-5-5`, a dated id…). */
const MODEL_ID = /^[a-z0-9][a-z0-9._:@/-]{1,149}$/i;

function read(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    // (Storage switched off, or a private window that refuses it.)
    return null;
  }
}

/** Why a text cannot be an API key, or null if it can. */
export function keyProblem(candidate: string): string | null {
  const key = candidate.trim();
  if (key === '') return msg('Paste your API key.');
  if (/\s/.test(key))
    return msg('An API key has no spaces or line breaks in it.');
  if (key.length < 20 || key.length > 400) {
    return msg('That does not look like an API key.');
  }
  return null;
}

/** `sk-ant-…wxyz`: enough to recognise a key by, and no more. */
export function maskKey(key: string): string {
  const prefix = /^(sk-ant-|sk-or-|sk-|xai-|gsk_|AIza)/.exec(key)?.[0];
  const start = prefix ?? key.slice(0, 3);
  return `${start}…${key.slice(-4)}`;
}

/** A model's name, from any provider's list; else its id. */
export function modelLabel(id: string): string {
  for (const provider of AI_PROVIDERS) {
    const model = provider.models.find((known) => known.id === id);
    if (model) return model.label;
  }
  return id;
}

/**
 * Which AI provider answers, the person's own key for it, and their choice
 * of model.
 *
 * All of it lives in this browser's localStorage and nowhere else: nothing
 * here talks to Freagram's server, and nothing may. A key leaves the browser
 * only in requests to its own provider, made by the assistant.
 */
@Injectable({ providedIn: 'root' })
export class AiSettings {
  private readonly auth = inject(AuthService);
  /** Counted up whenever what is stored may have changed. */
  private readonly revision = signal(0);

  /** Who answers: Anthropic unless another provider was chosen. */
  readonly provider = computed<AiProviderId>(() => {
    this.revision();
    const saved = read(PROVIDER_KEY);
    return isAiProvider(saved) ? saved : DEFAULT_AI_PROVIDER;
  });
  readonly providerInfo = computed<AiProvider>(() =>
    aiProvider(this.provider()),
  );
  /** The models offered by name for the provider in use. */
  readonly models = computed(() => this.providerInfo().models);
  readonly defaultModel = computed(() => this.models()[0].id);

  /** One key per account: somebody else signing in here does not get it. */
  private readonly keyName = computed(() => {
    const id = this.auth.user()?.id;
    return id ? `${keyPrefix(this.provider())}${id}` : null;
  });

  readonly key = computed<string | null>(() => {
    this.revision();
    const name = this.keyName();
    return (name && read(name)) || null;
  });
  readonly hasKey = computed(() => this.key() !== null);

  /** Whether a key is kept here for a provider (in use or not). */
  hasKeyFor(provider: AiProviderId): boolean {
    this.revision();
    const id = this.auth.user()?.id;
    return !!id && !!read(`${keyPrefix(provider)}${id}`);
  }
  /** The key in a form that can be shown. */
  readonly maskedKey = computed(() => {
    const key = this.key();
    return key ? maskKey(key) : null;
  });

  readonly model = computed(() => {
    this.revision();
    const saved = read(modelKey(this.provider()));
    return saved && MODEL_ID.test(saved) ? saved : this.defaultModel();
  });
  readonly modelLabel = computed(() => modelLabel(this.model()));

  constructor() {
    // Saved or removed in another tab: this one follows.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key === null || event.key.startsWith('freagram.ai.')) {
          this.revision.update((count) => count + 1);
        }
      });
    }
  }

  /** Saves the key. False if this browser does not keep it. */
  setKey(key: string): boolean {
    const name = this.keyName();
    if (!name || keyProblem(key)) return false;
    try {
      localStorage.setItem(name, key.trim());
    } catch {
      return false;
    }
    this.revision.update((count) => count + 1);
    return this.key() === key.trim();
  }

  removeKey(): void {
    const name = this.keyName();
    if (!name) return;
    try {
      localStorage.removeItem(name);
    } catch {
      // Nothing was stored, then.
    }
    this.revision.update((count) => count + 1);
  }

  /** Chooses who answers. Each provider keeps its own key and model. */
  setProvider(id: AiProviderId): void {
    try {
      if (id === DEFAULT_AI_PROVIDER) localStorage.removeItem(PROVIDER_KEY);
      else localStorage.setItem(PROVIDER_KEY, id);
    } catch {
      // Storage refused: nothing changes.
    }
    this.revision.update((count) => count + 1);
  }

  /** Chooses a model. False for something that cannot be a model id. */
  setModel(id: string): boolean {
    const model = id.trim();
    if (!MODEL_ID.test(model)) return false;
    try {
      const name = modelKey(this.provider());
      if (model === this.defaultModel()) localStorage.removeItem(name);
      else localStorage.setItem(name, model);
    } catch {
      return false;
    }
    this.revision.update((count) => count + 1);
    return true;
  }
}
