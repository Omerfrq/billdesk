// The right side: common questions, a free question box and the reply card.
import { useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, tip, Icon } from './ui.js';
import { askAI } from './api.js';
import { QUESTIONS, answerFor, matchQuestion } from '../core/answers.js';

const FIRST = 6,
  URDU = 'Inter, Gulzar, serif';
/** Keep English letters and numbers in order inside Urdu text. */
const ltr = (t) => t.replace(/[0-9A-Za-z][0-9A-Za-z ,.\-]*[0-9A-Za-z]/g, '\u2066$&\u2069');
const WORDS = {
  en: { hello: 'Dear customer,', bye: 'Kind regards,\nHelpdesk' },
  ur: { hello: 'محترم صارف،', bye: 'ہیلپ ڈیسک' }
};

function draftOf(answer, lang) {
  const { lead, rows } = lang === 'ur' ? answer.ur : answer,
    fix = lang === 'ur' ? ltr : (t) => t,
    { hello, bye } = WORDS[lang];
  const text = fix([hello, lead, rows.map(([a, b]) => `• ${a}: ${b}`).join('\n'), bye].filter(Boolean).join('\n\n'));
  return {
    hello,
    bye,
    text,
    lead: fix(lead),
    rows: rows.map(([label, value]) => {
      const inner = String(value).match(/^(.*) \((.*)\)$/),
        [main, more] = String(value).split(', about ');
      return {
        label: fix(label),
        value: fix(inner ? inner[1] : main),
        sub: inner ? inner[2].replace(/^surcharge (.*)$/, '$1 surcharge') : more ? `About ${more}` : ''
      };
    })
  };
}

function ReplyCard({ answer, lang, setLang, edited, onEdit }) {
  const [editing, setEditing] = useState(false),
    [copied, setCopied] = useState(''),
    box = useRef();
  const draft = draftOf(answer, lang),
    text = edited ?? draft.text,
    ur = lang === 'ur';
  const font = ur ? `font-family: ${URDU}; font-size: 18px; line-height: 2.05` : 'font-size: 15px; line-height: 1.55',
    dir = ur ? 'rtl' : 'ltr';
  useEffect(() => {
    if (editing) box.current?.focus();
  }, [editing]);
  useEffect(() => {
    setCopied('');
  }, [lang, text]);
  const pick = (l) => () => {
    setLang(l);
    setEditing(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied');
    } catch {
      setEditing(true);
      setCopied('Select the text to copy');
      setTimeout(() => box.current?.select(), 50);
    }
  };
  return html`<div class="rc">
    <div class="rh">
      <div role="group" aria-label="Reply language" style="display: flex; gap: 18px; flex: 1">
        <button type="button" class="lg" onClick=${pick('en')} aria-pressed=${!ur}>English</button
        ><button
          type="button"
          class="lg"
          lang="ur"
          onClick=${pick('ur')}
          aria-pressed=${ur}
          style="font-family: Gulzar, serif; font-size: 18px; line-height: 1; padding: 8px 2px 0"
        >
          اردو
        </button>
      </div>
      <button type="button" class="ed" onClick=${() => setEditing(!editing)}>
        <${Icon} name=${editing ? 'check' : 'edit'} size="15" />${editing ? 'Done' : 'Edit'}
      </button>
    </div>
    ${
      editing
        ? html`<textarea
            ref=${box}
            class="ta"
            aria-label="Your reply"
            dir=${dir}
            lang=${lang}
            value=${text}
            onInput=${(e) => onEdit(e.target.value)}
            onKeyDown=${(e) => e.key === 'Escape' && setEditing(false)}
            style=${`display: block; width: 100%; padding: 16px 18px; background: var(--tint); resize: none; text-align: start; ${font}`}
          ></textarea>`
        : html`<div dir=${dir} lang=${lang} style=${`padding: 16px 18px; ${font}`}>
            ${
              edited !== undefined
                ? html`<p style="white-space: pre-wrap">${text}</p>`
                : html`<p>${draft.hello}</p>
                    <p style="margin-top: 10px; white-space: pre-line">${draft.lead}</p>
                    ${
                      draft.rows.length
                        ? html`<dl style="margin: 12px 0 14px">
                            ${draft.rows.map(
                              (r) =>
                                html`<div
                                  style="display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 9px 0; border-top: 1px solid var(--on)"
                                >
                                  <dt class="g">
                                    ${r.label}${r.sub && html`<span style="display: block; font-size: 13px">${r.sub}</span>`}
                                  </dt>
                                  <dd
                                    style="margin: 0; font-weight: 500; font-variant-numeric: tabular-nums; text-align: end; text-wrap: balance"
                                  >
                                    ${r.value}
                                  </dd>
                                </div>`
                            )}
                          </dl>`
                        : html`<div style="height: 14px"></div>`
                    }
                    <p style="white-space: pre-line">${draft.bye}</p>`
            }
          </div>`
    }
    <div style="padding: 0 18px 18px">
      <button type="button" class="p" onClick=${copy} style="width: 100%; justify-content: center">
        ${copied || 'Copy reply'}</button
      ><span role="status" class="hid">${copied}</span>
    </div>
  </div>`;
}

export function AnswerPanel({ item, ai, leaving, onChange, onTab, onClose, onConnect }) {
  const { bill, asked = [], edits = {} } = item;
  const [open, setOpen] = useState('why'),
    [all, setAll] = useState(false),
    [lang, setLang] = useState('en'),
    [typed, setTyped] = useState(''),
    [state, setState] = useState({ busy: false, error: '' });
  const list = [
    ...QUESTIONS.filter((q, i) => all || i < FIRST || q.key === open).map((q) => ({
      ...q,
      answer: () => answerFor(bill, q.key)
    })),
    ...asked.map((a, i) => ({ key: `asked-${i}`, label: a.question, answer: () => a.answer }))
  ];
  const show = (q) => {
    setOpen(open === q.key ? null : q.key);
    if (open !== q.key && q.tab) onTab(q.tab);
  };
  const toQuestion = (key) => {
    const q = QUESTIONS.find((x) => x.key === key);
    setOpen(key);
    if (q?.tab) onTab(q.tab);
    setTyped('');
  };
  const ask = async (e) => {
    e.preventDefault();
    const question = typed.trim();
    if (!question || state.busy) return;
    const known = matchQuestion(question);
    if (known) {
      setState({ busy: false, error: '' });
      return toQuestion(known);
    }
    if (!ai.connected) return setState({ busy: false, error: 'Connect your AI to answer this one.', connect: true });
    setState({ busy: true, error: '' });
    try {
      const answer = await askAI(bill, question);
      if (QUESTIONS.some((q) => q.key === answer.key)) toQuestion(answer.key);
      else {
        onChange({ asked: [...asked, { question, answer }] });
        setOpen(`asked-${asked.length}`);
        setTyped('');
      }
      setState({ busy: false, error: '' });
    } catch (error) {
      setState({ busy: false, error: error.message, connect: ['no_key', 'bad_key'].includes(error.code) });
    }
  };
  return html`<aside class="ans" inert=${leaving} aria-label="Answers">
    <div style="display: flex; align-items: flex-start; padding-bottom: 12px">
      <h2 style="flex: 1">What did the customer ask?</h2>
      <button
        type="button"
        class="ed cx"
        aria-label="Close this panel"
        ...${tip('Close this panel')}
        onClick=${onClose}
      >
        <${Icon} name="close" />
      </button>
    </div>
    ${list.map((q) => {
      const on = open === q.key,
        slot = `${q.key}-${lang}`;
      return html`<div key=${q.key} style="border-top: 1px solid var(--line)">
        <button type="button" class="w" onClick=${() => show(q)} aria-expanded=${on}>
          <span style="flex: 1; min-width: 0; overflow-wrap: anywhere">${q.label}</span
          ><${Icon} name="down" color="var(--faint)" style=${on ? 'transform: rotate(180deg)' : ''} />
        </button>
        ${on && html`<div style="padding: 2px 0 22px"><${ReplyCard} key=${slot} answer=${q.answer()} lang=${lang} setLang=${setLang} edited=${edits[slot]} onEdit=${(text) => onChange({ edits: { ...edits, [slot]: text } })} /></div>`}
      </div>`;
    })}
    ${
      state.busy &&
      html`<div class="fade" style="border-top: 1px solid var(--line); padding: 16px 0 22px">
        <div style="font-size: 15px; font-weight: 500; overflow-wrap: anywhere">${typed}</div>
        <div class="rc" aria-hidden="true" style="margin-top: 14px; padding: 20px 18px">
          ${[38, 92, 78, 56].map((w) => html`<span class="sk" style=${`height: 12px; width: ${w}%`}></span>`)}
        </div>
      </div>`
    }
    <div style="border-top: 1px solid var(--line)">
      <button type="button" class="w" onClick=${() => setAll(!all)} style="color: var(--grey)">
        ${all ? 'Show fewer questions' : `Show ${QUESTIONS.length - FIRST} more questions`}
      </button>
    </div>
    <form onSubmit=${ask} style="border-top: 1px solid var(--line); padding-top: 18px">
      <label for="q" style="font-size: 15px; font-weight: 500">Something else?</label>
      <div style="display: flex; gap: 8px; margin-top: 10px">
        <input
          id="q"
          class="in"
          value=${typed}
          onInput=${(e) => setTyped(e.target.value)}
          readonly=${state.busy}
          placeholder="Type their question"
          maxlength="500"
          aria-describedby="qe"
          style="flex: 1; min-width: 0"
        /><button class="b" type="submit" disabled=${state.busy}>${state.busy ? 'Answering' : 'Answer'}</button>
      </div>
      <p id="qe" role="alert" class="err" style=${state.error ? 'margin-top: 8px' : ''}>
        ${state.error}${state.connect && html` <button type="button" class="tx" style="margin: 0; min-height: 0; color: var(--blue)" onClick=${onConnect}>Connect AI</button>`}
      </p>
    </form>
  </aside>`;
}
