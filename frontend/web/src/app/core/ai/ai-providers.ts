import { msg } from '../i18n/i18n.service';

/** A model offered by name. Any other model id can be typed in. */
export interface AiModel {
  id: string;
  /** Its name in full, and a short one for where room is scarce. */
  label: string;
  short: string;
  hint: string;
}

/** How a provider is spoken to: Anthropic's own API, or the OpenAI one. */
export type AiApi = 'anthropic' | 'openai';

export interface AiProvider {
  id: AiProviderId;
  name: string;
  api: AiApi;
  /** Where requests go. The page's CSP (frontend/web/csp.txt) allows these. */
  baseUrl: string;
  /** Shown in the key field, so that people recognise what goes there. */
  keyHint: string;
  /** Where a key is made. */
  consoleName: string;
  consoleUrl: string;
  /** The models offered by name; the first is the default. */
  models: readonly AiModel[];
  /**
   * Where a key can be checked, when the list of models does not need one
   * (and so says nothing about the key).
   */
  keyCheckPath?: string;
}

/**
 * The providers the assistant can use, with the person's own key. Each
 * accepts requests from a web page (CORS), so the key goes from this
 * browser to the provider and nowhere else.
 *
 * The models offered by name are the current ones at the time of writing.
 * "Check key" asks the provider which models the key can use, so a newer
 * one can always be picked, or typed in.
 */
export const AI_PROVIDERS = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    api: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    keyHint: 'sk-ant-…',
    consoleName: 'Claude Console',
    consoleUrl: 'https://platform.claude.com/settings/keys',
    models: [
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
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    api: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-…',
    consoleName: 'OpenAI Platform',
    consoleUrl: 'https://platform.openai.com/api-keys',
    models: [
      {
        id: 'gpt-6.2-sol',
        label: 'GPT-6.2 Sol',
        short: 'GPT-6.2 Sol',
        hint: msg('Balanced. A good default for diagrams.'),
      },
      {
        id: 'gpt-6.2-astra',
        label: 'GPT-6.2 Astra',
        short: 'GPT-6.2 Astra',
        hint: msg('The most capable, and the most expensive.'),
      },
      {
        id: 'gpt-6-luna',
        label: 'GPT-6 Luna',
        short: 'GPT-6 Luna',
        hint: msg('The fastest and cheapest.'),
      },
    ],
  },
  {
    id: 'google',
    name: 'Google Gemini',
    api: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyHint: 'AIza…',
    consoleName: 'Google AI Studio',
    consoleUrl: 'https://aistudio.google.com/apikey',
    models: [
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        short: 'Gemini 3.8 Flash',
        hint: msg('Balanced. A good default for diagrams.'),
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        short: 'Flash-Lite 3.5',
        hint: msg('The fastest and cheapest.'),
      },
    ],
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    api: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    keyHint: 'xai-…',
    consoleName: 'xAI Console',
    consoleUrl: 'https://console.x.ai',
    models: [
      {
        id: 'grok-4.7',
        label: 'Grok 4.7',
        short: 'Grok 4.7',
        hint: msg('Balanced. A good default for diagrams.'),
      },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    api: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    keyHint: '…',
    consoleName: 'Mistral console',
    consoleUrl: 'https://console.mistral.ai/api-keys',
    models: [
      {
        id: 'mistral-medium-latest',
        label: 'Mistral Medium',
        short: 'Mistral Medium',
        hint: msg('Balanced. A good default for diagrams.'),
      },
      {
        id: 'mistral-large-latest',
        label: 'Mistral Large',
        short: 'Mistral Large',
        hint: msg('For large or intricate diagrams.'),
      },
      {
        id: 'mistral-small-latest',
        label: 'Mistral Small',
        short: 'Mistral Small',
        hint: msg('The fastest and cheapest.'),
      },
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    api: 'openai',
    baseUrl: 'https://api.deepseek.com',
    keyHint: 'sk-…',
    consoleName: 'DeepSeek Platform',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
    models: [
      {
        id: 'deepseek-v4-pro',
        label: 'DeepSeek V4 Pro',
        short: 'V4 Pro',
        hint: msg('For large or intricate diagrams.'),
      },
      {
        id: 'deepseek-flash',
        label: 'DeepSeek Flash',
        short: 'Flash',
        hint: msg('The fastest and cheapest.'),
      },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    api: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyHint: 'gsk_…',
    consoleName: 'GroqCloud',
    consoleUrl: 'https://console.groq.com/keys',
    models: [
      {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B',
        short: 'GPT-OSS 120B',
        hint: msg('Open weights, answered very fast.'),
      },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    api: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-…',
    consoleName: 'OpenRouter',
    consoleUrl: 'https://openrouter.ai/settings/keys',
    keyCheckPath: '/key',
    models: [
      {
        id: 'openrouter/auto',
        label: 'Auto',
        short: 'Auto',
        hint: msg('OpenRouter picks a model for each request.'),
      },
    ],
  },
] as const satisfies readonly (Omit<AiProvider, 'id'> & { id: string })[];

export type AiProviderId = (typeof AI_PROVIDERS)[number]['id'];
export const DEFAULT_AI_PROVIDER: AiProviderId = 'anthropic';

export function aiProvider(id: string): AiProvider {
  return (AI_PROVIDERS.find((provider) => provider.id === id) ??
    AI_PROVIDERS[0]) as AiProvider;
}

export function isAiProvider(id: unknown): id is AiProviderId {
  return AI_PROVIDERS.some((provider) => provider.id === id);
}
