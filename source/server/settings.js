// The connected AI. A key comes from .env or from "Connect AI" in the app. A key typed into the
// app stays in this process's memory: it is never written to disk, logged or sent back to the page.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROVIDERS, createModel, providerForKey, testModel } from '../ai/providers.js';
import { NO_KEY, AppError } from '../ai/errors.js';

const file = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
const env = (name) => (process.env[name] ?? '').trim();

let model = null;
const keys = {}; // One per service, so switching between them doesn't mean pasting a key again.

export function modelFromEnv() {
  const key = env('API_KEY');
  if (!key || key === 'your-api-key-here') return null;
  const provider = env('MODEL_PROVIDER').toLowerCase();
  if (provider && !PROVIDERS.some((p) => p.id === provider)) throw new AppError('bad_key', `MODEL_PROVIDER in .env should be one of ${PROVIDERS.map((p) => p.id).join(', ')}.`);
  return createModel({ provider, key, model: env('MODEL_NAME') });
}
export function useEnv() { model = modelFromEnv(); if (model) keys[model.provider] = env('API_KEY'); }
export function currentModel() { if (!model) throw NO_KEY(); return model; }
export const status = () => ({ connected: !!model, provider: model?.provider ?? null, label: model?.label ?? null, model: model?.model ?? null, name: model?.name ?? null, providers: PROVIDERS.map((p) => ({ ...p, saved: p.id in keys })) });

export async function connect({ key = '', provider = '', model: wanted = '' }) {
  // The key's own shape wins over the picked service, so pasting a Gemini key with Claude picked still works.
  const id = (key && providerForKey(key)) || provider, secret = key.trim() || keys[id];
  if (!secret) throw new AppError('bad_key', 'Paste your key first.');
  const next = createModel({ key: secret, provider: id, model: id === provider ? wanted : '' });
  await testModel(next);
  keys[next.provider] = secret;
  model = next;
  return status();
}
export function disconnect() { if (model) delete keys[model.provider]; model = null; return status(); }
