// Which AI to use. A key typed into the app stays in that browser tab and comes with each request,
// so people sharing one Billdesk never use each other's key. The server doesn't keep or log it.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createClaudeCode } from '../ai/claude-code.js';
import { createModel, testModel } from '../ai/providers.js';
import { PROVIDERS, providerForKey } from '../core/models.js';
import { NO_KEY, AppError } from '../ai/errors.js';

const file = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
const env = (name) => (process.env[name] ?? '').trim();

let own = null; // The model set up in .env, if any.

/** `plan` allows Claude Code, which uses the owner's Claude plan. Only the results command passes it. */
export function modelFromEnv({ plan = false } = {}) {
  const provider = env('MODEL_PROVIDER').toLowerCase();
  if (provider === 'claude-code') return plan ? createClaudeCode(env('MODEL_NAME')) : null;
  const key = env('API_KEY');
  if (!key || key === 'your-api-key-here') return null;
  if (provider && !PROVIDERS.some((p) => p.id === provider))
    throw new AppError('bad_key', `MODEL_PROVIDER in .env should be one of ${PROVIDERS.map((p) => p.id).join(', ')}.`);
  return createModel({ provider, key, model: env('MODEL_NAME') });
}
export function useEnv() {
  own = modelFromEnv();
}

/** The model for one request: the key the page sent, or else the one in .env. */
export function modelFor({ key = '', provider = '', model = '' }) {
  if (key) return createModel({ key, provider, model });
  if (!own || (provider && provider !== own.provider)) throw NO_KEY();
  return model && model !== own.model ? createModel({ key: env('API_KEY'), provider: own.provider, model }) : own;
}
const about = ({ provider, label, model, name }) => ({ provider, label, model, name });
export const status = () => ({ own: own && about(own) });

export async function connect(choice) {
  const [key, provider, model] = ['key', 'provider', 'model'].map((name) =>
    typeof choice?.[name] === 'string' ? choice[name] : ''
  );
  // The key's own shape wins over the picked service, so pasting a Gemini key with Claude picked still works.
  const id = (key && providerForKey(key)) || provider;
  const next = modelFor({ key: key.trim(), provider: id, model: id === provider ? model : '' });
  await testModel(next);
  return about(next);
}
