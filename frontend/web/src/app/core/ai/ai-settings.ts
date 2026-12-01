import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { msg } from '../i18n/i18n.service';

/** A model the assistant can be asked to use. */
export interface AiModel {
  id: string;
  /** Its name in full, and a short one for where room is scarce. */
  label: string;
  short: string;
  hint: string;
}

/**
 * The models offered by name. (Any other model id can be typed in: these
 * are the current ones at the time of writing, not a limit.)
 */
export const AI_MODELS: readonly AiModel[] = [
  {
    id: 'claude-sonnet-5-5',
    label: msg('Claude Sonnet 5.5'),
    short: 'Sonnet 5.5',
    hint: msg('Balanced. A good default for diagrams.'),
  },
  {
    id: 'claude-opus-5-5',
    label: msg('Claude Opus 5.5'),
    short: 'Opus 5.5',
    hint: msg('For large or intricate diagrams.'),
  },
  {
    id: 'claude-haiku-5-5',
    label: msg('Claude Haiku 5.5'),
    short: 'Haiku 5.5',
    hint: msg('The fastest and cheapest.'),
  },
  {
    id: 'claude-fable-5-2',
    label: msg('Claude Fable 5.2'),
    short: 'Fable 5.2',
    hint: msg('The most capable, and the most expensive.'),
  },
];

export const DEFAULT_AI_MODEL = 'claude-sonnet-5-5';

/** Where the key is kept: one per signed-in person, in this browser. */
const KEY_PREFIX = 'freagram.ai.key.';
const MODEL_KEY = 'freagram.ai.model';

/** What a model id may look like (`claude-sonnet-5-5`, a dated id…). */
const MODEL_ID = /^[a-z0-9][a-z0-9._:@-]{1,99}$/i;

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
  if (key === '') return msg('Paste your Anthropic API key.');
  if (/\s/.test(key))
    return msg('An API key has no spaces or line breaks in it.');
  if (key.length < 20 || key.length > 400) {
    return msg('That does not look like an API key.');
  }
  return null;
}

/** `sk-ant-…wxyz`: enough to recognise a key by, and no more. */
export function maskKey(key: string): string {
  const start = key.startsWith('sk-ant-') ? 'sk-ant-' : key.slice(0, 3);
  return `${start}…${key.slice(-4)}`;
}

export function modelLabel(id: string): string {
  return AI_MODELS.find((model) => model.id === id)?.label ?? id;
}

/**
 * The person's own Anthropic API key and their choice of model.
 *
 * Both live in this browser's localStorage and nowhere else: nothing here
 * talks to Freagram's server, and nothing may. The key leaves the browser
 * only in requests to api.anthropic.com, made by the assistant.
 */
@Injectable({ providedIn: 'root' })
export class AiSettings {
  private readonly auth = inject(AuthService);
  /** Counted up whenever what is stored may have changed. */
  private readonly revision = signal(0);

  /** One key per account: somebody else signing in here does not get it. */
  private readonly keyName = computed(() => {
    const id = this.auth.user()?.id;
    return id ? `${KEY_PREFIX}${id}` : null;
  });

  readonly key = computed<string | null>(() => {
    this.revision();
    const name = this.keyName();
    return (name && read(name)) || null;
  });
  readonly hasKey = computed(() => this.key() !== null);
  /** The key in a form that can be shown. */
  readonly maskedKey = computed(() => {
    const key = this.key();
    return key ? maskKey(key) : null;
  });

  readonly model = computed(() => {
    this.revision();
    const saved = read(MODEL_KEY);
    return saved && MODEL_ID.test(saved) ? saved : DEFAULT_AI_MODEL;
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

  /** Chooses a model. False for something that cannot be a model id. */
  setModel(id: string): boolean {
    const model = id.trim();
    if (!MODEL_ID.test(model)) return false;
    try {
      if (model === DEFAULT_AI_MODEL) localStorage.removeItem(MODEL_KEY);
      else localStorage.setItem(MODEL_KEY, model);
    } catch {
      return false;
    }
    this.revision.update((count) => count + 1);
    return true;
  }
}
