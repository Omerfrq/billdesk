// Calls to Billdesk's own server. Errors come back as { code, message }, ready to show.
async function call(path, options = {}) {
  let response;
  try { response = await fetch(path, options); } catch { throw { code: 'offline', message: 'Billdesk’s server isn’t answering. Check that it is still running.' }; }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw data?.message ? data : { code: 'failed', message: 'Something went wrong. Try again.' };
  return data;
}
const post = (path, data) => call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data ?? {}) });
const photo = (path, file) => call(path, { method: 'POST', body: file });

export const getStatus = () => call('/api/status');
export const connectAI = (choice) => post('/api/connect', choice);
export const disconnectAI = () => post('/api/disconnect');
export const readPhoto = (file) => photo('/api/read', file);
export const findWords = (file) => photo('/api/words', file).then((r) => r.words);
export const askAI = (bill, question) => post('/api/ask', { bill, question });
export const getSamples = () => call('/samples/samples.json');
