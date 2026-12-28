// Calls to Billdesk's own server. Errors come back as { code, message }, ready to show.
import { PROVIDERS } from '../core/models.js';

async function call(path, options = {}) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw { code: 'offline', message: 'Billdesk’s server isn’t answering. Check that it is still running.' };
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw data?.message ? data : { code: 'failed', message: 'Something went wrong. Try again.' };
  return data;
}
const post = (path, data) =>
  call(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...withKey() },
    body: JSON.stringify(data ?? {})
  });
// Keys live in this tab only, one per service, and go when the tab is closed.
const TAB = 'billdesk-ai';
const tab = () => {
  try {
    return JSON.parse(sessionStorage.getItem(TAB)) ?? { keys: {} };
  } catch {
    return { keys: {} };
  }
};
const keep = (value) => sessionStorage.setItem(TAB, JSON.stringify(value));
function withKey() {
  const { keys, using } = tab();
  if (!using) return {};
  return {
    'X-AI-Provider': using.provider,
    'X-AI-Model': using.model,
    ...(keys[using.provider] && { 'X-AI-Key': keys[using.provider] })
  };
}

let server = { own: null }; // The model set up in the server's .env, if there is one.
export function connection() {
  const { keys, using } = tab(),
    now = using ?? server.own;
  return {
    ...now,
    connected: !!now,
    typed: !!using,
    providers: PROVIDERS.map((p) => ({ ...p, saved: p.id in keys || p.id === server.own?.provider }))
  };
}

// Hosts such as Vercel turn away requests over 4.5 MB, so make a very large photo smaller first.
const MOST = 4_000_000,
  EDGE = 2500;
async function small(file) {
  if (file.size <= MOST) return file;
  try {
    const image = await createImageBitmap(file),
      scale = Math.min(1, EDGE / Math.max(image.width, image.height));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(image.width * scale),
      height: Math.round(image.height * scale)
    });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done) => {
      canvas.toBlob((blob) => done(blob ?? file), 'image/jpeg', 0.92);
    });
  } catch {
    return file;
  } // The server says what is wrong with a file nobody can open.
}
const photo = async (path, file) => call(path, { method: 'POST', headers: withKey(), body: await small(file) });

export const getStatus = async () => {
  server = await call('/api/status');
  return connection();
};
export async function connectAI({ key, provider, model }) {
  const typed = key.trim(),
    { keys } = tab(),
    using = await post('/api/connect', { key: typed || keys[provider], provider, model });
  keep({ keys: typed ? { ...keys, [using.provider]: typed } : keys, using });
  return connection();
}
export async function disconnectAI() {
  const { keys, using } = tab();
  if (using) delete keys[using.provider];
  keep({ keys });
  return connection();
}
export const readPhoto = (file) => photo('/api/read', file);
export const findWords = (file) => photo('/api/words', file).then((r) => r.words);
export const askAI = (bill, question) => post('/api/ask', { bill, question });
export const getSamples = () => call('/samples/samples.json');
