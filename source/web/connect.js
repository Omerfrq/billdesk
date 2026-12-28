// "Connect AI": pick a service, paste a key, pick a model.
import { useState } from '/vendor/hooks.js';
import { html, Icon } from './ui.js';
import { connectAI, disconnectAI } from './api.js';

const SHAPES = [['anthropic', /^sk-ant-/], ['gemini', /^(AIza|AQ\.)/], ['openai', /^sk-/]];

export function ConnectButton({ ai, open, onToggle }) {
  const label = ai.connected ? `${ai.label} ${ai.name.replace(/^Gemini /, '')} connected` : 'Connect AI';
  return html`<button type="button" class="b" onClick=${onToggle} aria-label=${ai.connected ? `${label}. Change` : label} aria-expanded=${open} aria-controls="key">
    ${ai.connected ? html`<img src=${`/ai/${ai.provider}.svg`} alt="" width="16" height="16" />` : html`<${Icon} name="key" width="1.3" />`}
    <span class="kl">${ai.connected ? ai.name : label}</span></button>`;
}

export function ConnectPanel({ ai, onChange, onClose }) {
  const [service, setService] = useState(ai.provider ?? ai.providers[0].id), [key, setKey] = useState(''), [picked, setPicked] = useState(ai.connected ? { [ai.provider]: ai.model } : {});
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const now = ai.providers.find((p) => p.id === service), model = picked[service] ?? now.models[0].id;
  // A model named in .env may not be on the list. Keep it as a choice.
  const models = now.models.some((m) => m.id === model) ? now.models : [{ id: model, name: model, about: '' }, ...now.models];
  const option = (m, i) => html`<option value=${m.id}>${m.name}${m.id === now.models[0].id ? ' (recommended)' : m.about ? ` (${m.about})` : ''}</option>`;
  const older = models.filter((m) => m.older);

  const type = (e) => {
    const value = e.target.value, match = SHAPES.find(([, shape]) => shape.test(value.trim()));
    setKey(value); setError('');
    if (match) setService(match[0]); // The key says which service it is for.
  };
  const run = async (work, close) => {
    setBusy(true); setError('');
    try { onChange(await work()); setKey(''); if (close) onClose(); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const save = (e) => { e.preventDefault(); if (busy) return; if (!key.trim() && !now.saved) return setError('Paste your key first.'); run(() => connectAI({ provider: service, key, model }), true); };
  const same = ai.connected && ai.provider === service && ai.model === model && !key.trim();

  return html`<form id="key" class="kp" onSubmit=${save} onKeyDown=${(e) => e.key === 'Escape' && onClose()}>
    <h2 style="font-size: 18px">Connect your AI</h2>
    <p class="g" style="margin-top: 4px">Billdesk uses it to read bills. Your key stays in this tab until you close it, and Billdesk never saves it anywhere else.</p>
    <fieldset class="bl"><legend class="hid">AI service</legend><div class="svc">${ai.providers.map((p) => html`<label key=${p.id}><input type="radio" name="service" checked=${p.id === service} onChange=${() => { setService(p.id); setError(''); }} /><img src=${`/ai/${p.id}.svg`} alt="" />${p.label}</label>`)}</div></fieldset>
    <div class="fl"><label for="kv">API key</label><a href=${now.keyPage} target="_blank" rel="noreferrer">Get a key</a></div>
    <input id="kv" type="password" autocomplete="off" spellcheck="false" class="in" value=${key} onInput=${type} placeholder=${now.saved ? 'Key added' : `Paste your ${now.label} key`} aria-describedby="ke" />
    <div class="fl"><label for="mv">Model</label></div>
    <select id="mv" class="in" value=${model} onChange=${(e) => setPicked({ ...picked, [service]: e.target.value })}>
      ${older.length ? html`<optgroup label="Current">${models.filter((m) => !m.older).map(option)}</optgroup><optgroup label="Older">${older.map(option)}</optgroup>` : models.map(option)}
    </select>
    <p id="ke" role="alert" class="err" style=${error ? 'margin-top: 10px' : ''}>${error}</p>
    <div style="display: flex; gap: 8px; margin-top: 18px"><button type="submit" class="p" disabled=${busy || same}>${busy ? 'Checking the key' : same ? 'Connected' : ai.connected && now.saved && !key.trim() ? 'Use this model' : 'Connect'}</button>
    ${ai.typed && html`<button type="button" class="b" disabled=${busy} onClick=${() => run(disconnectAI, false)}>Disconnect</button>`}</div>
  </form>`;
}
