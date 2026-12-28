// One small interface over three AI services. Everything else in the app calls model.ask() and
// does not know which service is behind it.
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI, ApiError as GeminiError } from '@google/genai';
import OpenAI from 'openai';
import { PROVIDERS, providerForKey } from '../core/models.js';
import { AppError, NO_KEY } from './errors.js';

const MAX_TOKENS = 32000,
  TIMEOUT = 5 * 60 * 1000;

// Request settings that not every Claude model takes. Models without a note take all of them.
const CLAUDE = {
  'claude-haiku-5-5': { fallback: false },
  'claude-sonnet-5': { fallback: false },
  'claude-opus-4-8': { fallback: false },
  'claude-opus-4-7': { fallback: false },
  'claude-opus-4-6': { fallback: false },
  'claude-sonnet-4-6': { fallback: false },
  'claude-haiku-4-5': { fallback: false, thinking: false }
};

/** How to call each service. Its models are in core/models.js. MODEL_NAME in .env also takes names that are not listed there. */
const SERVICES = {
  anthropic: {
    connect(apiKey, model) {
      const client = new Anthropic({ apiKey, timeout: TIMEOUT }),
        { fallback = true, thinking = true } = CLAUDE[model] ?? {};
      return async ({ system, text, images, schema, effort }) => {
        const message = await client.beta.messages
          .stream({
            model,
            max_tokens: MAX_TOKENS,
            system,
            // If a safety filter wrongly stops a bill, the service retries it on another Claude model.
            ...(fallback && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
            ...(thinking && { thinking: { type: 'adaptive' } }),
            output_config: { ...(thinking && { effort }), format: { type: 'json_schema', schema } },
            messages: [
              {
                role: 'user',
                content: [
                  ...images.map((i) => ({
                    type: 'image',
                    source: { type: 'base64', media_type: i.type, data: i.data }
                  })),
                  { type: 'text', text }
                ]
              }
            ]
          })
          .finalMessage();
        if (message.stop_reason === 'refusal')
          throw new AppError('refused', 'The AI declined to read this. Try another photo of the bill.');
        if (message.stop_reason !== 'end_turn')
          throw new AppError('incomplete', 'The AI didn’t finish its answer. Try again.');
        return message.content
          .filter((b) => b.type === 'text')
          .map((b) => b.text)
          .join('');
      };
    }
  },
  gemini: {
    connect(apiKey, model) {
      const client = new GoogleGenAI({ apiKey, httpOptions: { timeout: TIMEOUT } });
      return async ({ system, text, images, schema, effort }) => {
        const result = await client.interactions.create({
          model,
          system_instruction: system,
          store: false,
          input: [...images.map((i) => ({ type: 'image', data: i.data, mime_type: i.type })), { type: 'text', text }],
          response_format: { type: 'text', mime_type: 'application/json', schema },
          generation_config: { max_output_tokens: MAX_TOKENS, thinking_level: effort }
        });
        return result.output_text;
      };
    }
  },
  openai: {
    connect(apiKey, model) {
      const client = new OpenAI({ apiKey, timeout: TIMEOUT });
      return async ({ system, text, images, schema, effort }) => {
        const response = await client.responses.create({
          model,
          instructions: system,
          store: false,
          max_output_tokens: MAX_TOKENS,
          reasoning: { effort },
          input: [
            {
              role: 'user',
              content: [
                ...images.map((i) => ({
                  type: 'input_image',
                  detail: 'original',
                  image_url: `data:${i.type};base64,${i.data}`
                })),
                { type: 'input_text', text }
              ]
            }
          ],
          text: { format: { type: 'json_schema', name: 'result', schema, strict: true } }
        });
        return response.output_text;
      };
    }
  }
};

/** Turn an SDK error into something a helpdesk person can act on. Never include the raw text: it can echo the key. */
function explain(error, label) {
  if (error instanceof AppError) return error;
  const status = error?.status,
    text = String(error?.message ?? '');
  if (status === 401 || status === 403 || (status === 400 && error instanceof GeminiError && /api key/i.test(text)))
    return new AppError(
      'bad_key',
      `${label} didn’t accept this key. Check that it was copied in full and is still active.`
    );
  if (status === 404)
    return new AppError('bad_model', `${label} doesn’t offer this model on your account. Pick another model.`);
  if (status === 429)
    return new AppError(
      'busy',
      `${label} says the limit is reached. Wait a minute, or check the credit on your account.`
    );
  if (status === 413) return new AppError('too_large', 'This photo is too large for the AI. Try a smaller one.');
  if (status >= 500) return new AppError('busy', `${label} is busy right now. Try again in a minute.`);
  if (status >= 400)
    return new AppError(
      'failed',
      `${label} couldn’t take this request (code ${status}). Try again, or try another key.`
    );
  return new AppError('offline', `Couldn’t reach ${label}. Check the internet connection and try again.`);
}

export function createModel({ provider, key, model }) {
  if (!key?.trim()) throw NO_KEY();
  const id = provider || providerForKey(key),
    about = PROVIDERS.find((p) => p.id === id);
  if (!about) throw new AppError('bad_key', 'This doesn’t look like a Claude, Gemini or OpenAI key.');
  const name = modelName(model, about.models);
  return asModel(
    { provider: id, label: about.label, model: name, models: about.models },
    SERVICES[id].connect(key.trim(), name)
  );
}

/** The model asked for, or the recommended one. */
export function modelName(wanted, models) {
  const name = wanted || models[0].id;
  if (!/^[\w.:/-]{1,100}$/.test(name)) throw new AppError('bad_model', 'Pick a model from the list.');
  return name;
}

/** Wraps a `send` function that returns JSON text, adding one more try and clear errors. */
export function asModel({ provider, label, model, models }, send) {
  return {
    provider,
    label,
    model,
    name: models.find((m) => m.id === model)?.name ?? model,
    /** Send text and images, get back an object that follows `schema`. */
    async ask({ system, text, images = [], schema, effort = 'high' }) {
      for (let attempt = 1; ; attempt++) {
        try {
          return JSON.parse(await send({ system, text, images, schema, effort }));
        } catch (error) {
          const broken = error instanceof SyntaxError || error?.code === 'incomplete';
          if (broken && attempt === 1) continue;
          throw broken
            ? new AppError('incomplete', 'The AI didn’t finish its answer. Try again.')
            : explain(error, label);
        }
      }
    }
  };
}

/** One tiny request, so a wrong key is caught when it is entered and not on the first bill. */
export const testModel = (model) =>
  model.ask({
    system: 'Reply with the requested JSON.',
    text: 'Set ok to yes.',
    effort: 'low',
    schema: { type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'], additionalProperties: false }
  });
