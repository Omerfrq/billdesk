// One small interface over three AI services. Everything else in the app calls model.ask() and
// does not know which service is behind it.
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI, ApiError as GeminiError } from '@google/genai';
import OpenAI from 'openai';
import { AppError, NO_KEY } from './errors.js';

const MAX_TOKENS = 32000, TIMEOUT = 5 * 60 * 1000;

// Request settings that not every Claude model takes. Models without a note take all of them.
const CLAUDE = { 'claude-haiku-5-5': { fallback: false }, 'claude-sonnet-5': { fallback: false }, 'claude-opus-4-8': { fallback: false }, 'claude-opus-4-7': { fallback: false }, 'claude-opus-4-6': { fallback: false }, 'claude-sonnet-4-6': { fallback: false }, 'claude-haiku-4-5': { fallback: false, thinking: false } };

/** The first model of each service is the default. MODEL_NAME in .env also takes names that are not listed here. */
const SERVICES = {
  anthropic: {
    label: 'Claude', key: /^sk-ant-/, keyPage: 'https://platform.claude.com/settings/keys',
    models: [
      ['claude-opus-5-6', 'Opus 5.6'], ['claude-sonnet-5-6', 'Sonnet 5.6', 'half the price'], ['claude-haiku-5-5', 'Haiku 5.5', 'lowest price'], ['claude-fable-5-2', 'Fable 5.2', 'most capable, double the price'],
      ...[['claude-opus-5-5', 'Opus 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-fable-5-1', 'Fable 5.1'], ['claude-fable-5', 'Fable 5'], ['claude-opus-5', 'Opus 5'], ['claude-sonnet-5', 'Sonnet 5'], ['claude-opus-4-8', 'Opus 4.8'], ['claude-opus-4-7', 'Opus 4.7'], ['claude-opus-4-6', 'Opus 4.6'], ['claude-sonnet-4-6', 'Sonnet 4.6'], ['claude-haiku-4-5', 'Haiku 4.5']].map(([id, name]) => [id, name, '', true])
    ],
    connect(apiKey, model) {
      const client = new Anthropic({ apiKey, timeout: TIMEOUT }), { fallback = true, thinking = true } = CLAUDE[model] ?? {};
      return async ({ system, text, images, schema, effort }) => {
        const message = await client.beta.messages.stream({
          model, max_tokens: MAX_TOKENS, system,
          // If a safety filter wrongly stops a bill, the service retries it on another Claude model.
          ...(fallback && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
          ...(thinking && { thinking: { type: 'adaptive' } }),
          output_config: { ...(thinking && { effort }), format: { type: 'json_schema', schema } },
          messages: [{ role: 'user', content: [...images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } })), { type: 'text', text }] }]
        }).finalMessage();
        if (message.stop_reason === 'refusal') throw new AppError('refused', 'The AI declined to read this. Try another photo of the bill.');
        if (message.stop_reason !== 'end_turn') throw new AppError('incomplete', 'The AI didn’t finish its answer. Try again.');
        return message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      };
    }
  },
  gemini: {
    label: 'Gemini', key: /^(AIza|AQ\.)/, keyPage: 'https://aistudio.google.com/apikey',
    models: [['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-helium', 'Gemini Helium', 'newest'], ['gemini-4-neon', 'Gemini 4 Neon', 'double the price'], ['gemini-4-carbon', 'Gemini 4 Carbon', 'higher price'], ['gemini-4-argon', 'Gemini 4 Argon', 'higher price']],
    connect(apiKey, model) {
      const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: TIMEOUT } });
      return async ({ system, text, images, schema, effort }) => {
        const result = await client.interactions.create({
          model, system_instruction: system, store: false,
          input: [...images.map((i) => ({ type: 'image', data: i.data, mime_type: i.type })), { type: 'text', text }],
          response_format: { type: 'text', mime_type: 'application/json', schema },
          generation_config: { max_output_tokens: MAX_TOKENS, thinking_level: effort }
        });
        return result.output_text;
      };
    }
  },
  openai: {
    label: 'OpenAI', key: /^sk-/, keyPage: 'https://platform.openai.com/api-keys',
    models: [['gpt-6.2-sol', 'GPT-6.2 Sol'], ['gpt-6.1-terra', 'GPT-6.1 Terra', 'half the price'], ['gpt-6-luna', 'GPT-6 Luna', 'lowest price'], ['gpt-6.3-astra', 'GPT-6.3 Astra', 'most capable, higher price'], ['gpt-6.2-astra', 'GPT-6.2 Astra', '', true], ['gpt-6.1-sol', 'GPT-6.1 Sol', '', true]],
    connect(apiKey, model) {
      const client = new OpenAI({ apiKey, timeout: TIMEOUT });
      return async ({ system, text, images, schema, effort }) => {
        const response = await client.responses.create({
          model, instructions: system, store: false, max_output_tokens: MAX_TOKENS, reasoning: { effort },
          input: [{ role: 'user', content: [...images.map((i) => ({ type: 'input_image', detail: 'original', image_url: `data:${i.type};base64,${i.data}` })), { type: 'input_text', text }] }],
          text: { format: { type: 'json_schema', name: 'result', schema, strict: true } }
        });
        return response.output_text;
      };
    }
  }
};

export const PROVIDERS = Object.entries(SERVICES).map(([id, s]) => ({ id, label: s.label, keyPage: s.keyPage, models: s.models.map(([model, name, about = '', older = false]) => ({ id: model, name, about, older })) }));

/** Guess the service from the shape of the key, so people only have to paste it. */
export const providerForKey = (key) => Object.keys(SERVICES).find((id) => SERVICES[id].key.test(key.trim())) ?? null;

/** Turn an SDK error into something a helpdesk person can act on. Never include the raw text: it can echo the key. */
function explain(error, label) {
  if (error instanceof AppError) return error;
  const status = error?.status, text = String(error?.message ?? '');
  if (status === 401 || status === 403 || (status === 400 && error instanceof GeminiError && /api key/i.test(text))) return new AppError('bad_key', `${label} didn’t accept this key. Check that it was copied in full and is still active.`);
  if (status === 404) return new AppError('bad_model', `${label} doesn’t offer this model on your account. Pick another model.`);
  if (status === 429) return new AppError('busy', `${label} says the limit is reached. Wait a minute, or check the credit on your account.`);
  if (status === 413) return new AppError('too_large', 'This photo is too large for the AI. Try a smaller one.');
  if (status >= 500) return new AppError('busy', `${label} is busy right now. Try again in a minute.`);
  if (status >= 400) return new AppError('failed', `${label} couldn’t take this request (code ${status}). Try again, or try another key.`);
  return new AppError('offline', `Couldn’t reach ${label}. Check the internet connection and try again.`);
}

export function createModel({ provider, key, model }) {
  if (!key?.trim()) throw NO_KEY();
  const id = provider || providerForKey(key), service = SERVICES[id];
  if (!service) throw new AppError('bad_key', 'This doesn’t look like a Claude, Gemini or OpenAI key.');
  const name = model || service.models[0][0], send = service.connect(key.trim(), name);
  return {
    provider: id, label: service.label, model: name, name: service.models.find(([m]) => m === name)?.[1] ?? name,
    /** Send text and images, get back an object that follows `schema`. */
    async ask({ system, text, images = [], schema, effort = 'high' }) {
      for (let attempt = 1; ; attempt++) {
        try {
          return JSON.parse(await send({ system, text, images, schema, effort }));
        } catch (error) {
          const broken = error instanceof SyntaxError || error?.code === 'incomplete';
          if (broken && attempt === 1) continue;
          throw broken ? new AppError('incomplete', 'The AI didn’t finish its answer. Try again.') : explain(error, service.label);
        }
      }
    }
  };
}

/** One tiny request, so a wrong key is caught when it is entered and not on the first bill. */
export const testModel = (model) => model.ask({ system: 'Reply with the requested JSON.', text: 'Set ok to yes.', effort: 'low', schema: { type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'], additionalProperties: false } });
