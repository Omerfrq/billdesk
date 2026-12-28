// The bill screen: list of bills, one bill's details in tabs, the original photo and the reply panel.
import { useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, Dot, Icon, Logo, companyName, shortName } from './ui.js';
import { AnswerPanel } from './reply.js';
import { chargesView, checksView, dueState, meterFacts, openPoints, paySteps, paymentsView, status, title, toConfirm, tryValue, usageView } from './view.js';
import { dateName, dateShort, monthName, num, pkr } from '../core/format.js';
import { caseStatus, reviewNotes } from '../core/checks.js';

const TABS = [['charges', 'Charges'], ['usage', 'Usage'], ['payments', 'Payments'], ['checks', 'Checks'], ['meter', 'Meter']];

export function BillList({ items, current, find, open, onPick }) {
  const words = find.trim().toLowerCase(), found = items.filter((i) => `${title(i)} ${companyName(i.bill.provider)}`.toLowerCase().includes(words));
  const groups = [['Needs review', 'look', 'review'], ['Ready', 'good', 'ready']].map(([name, dot, kind]) => ({ name, dot, items: found.filter((i) => status(i) === kind) })).filter((g) => g.items.length);
  return html`<nav class="side" aria-label="Bills"><div id="ls" class=${open || words ? 'ls on' : 'ls'}>
    ${groups.map((g) => html`<div key=${g.name}><h2 class="gh" title=${g.name} style="display: flex; align-items: center; gap: 9px; font-size: 15px; letter-spacing: -.01em"><${Dot} kind=${g.dot} /><span class="fx" style="flex: 1">${g.name}</span><span class="g fx" style="font-weight: 400">${g.items.length}</span></h2>
      ${g.items.map((i) => { const { payable, dueDate, provider } = i.bill, amount = payable === null ? 'amount not readable' : payable < 0 ? `${pkr(-payable)} in credit, nothing to pay` : pkr(payable), full = `${title(i)}, ${amount}${dueDate ? `, due ${dateName(dueDate)}` : ''}`; return html`<button type="button" class="it" key=${i.id} title=${full} aria-label=${full} aria-current=${i.id === current} onClick=${() => onPick(i.id)} style="gap: 14px"><${ListLogo} provider=${provider} /><span class="fx" style="flex: 1; min-width: 0; line-height: 1.4"><span style="display: block; color: #171717; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${shortName(provider)}${i.bill.month ? ` ${monthName(i.bill.month).split(' ')[0]}` : ''}</span><span class="g" style="display: block; font-size: 13px; font-weight: 400">${dueDate ? `Due ${dateShort(dueDate).replace(/ \d{4}$/, '')}` : 'No due date'}</span></span><span class="fx" style="color: #171717; font-weight: 400; font-variant-numeric: tabular-nums">${payable === null ? '' : num(payable).replace('-', '−')}</span></button>`; })}</div>`)}
    ${!found.length && html`<p class="g" style="padding: 18px 20px">No bills match. Try a provider or a month.</p>`}</div></nav>`;
}
const ListLogo = ({ provider }) => (provider ? html`<img src=${`/logos/${provider}.png`} alt="" style="flex: none; display: block; width: 30px; height: 30px; object-fit: contain; mix-blend-mode: multiply" />` : html`<${Logo} size="30" />`);

function Header({ bill }) {
  const due = dueState(bill), note = (kind, text, color) => html`<div style=${`display: flex; align-items: center; gap: 7px; margin-top: 4px; font-size: 16px; font-weight: 500; color: ${color}`}><${Dot} kind=${kind} />${text}</div>`;
  if (due.kind === 'unknown') return html`<div class="big" style="font-size: 30px">Amount not readable</div>${note('look', 'Look for it on the original bill', '#a8480a')}`;
  if (due.kind === 'credit') return html`${due.amount ? html`<div style="font-size: 15px; font-weight: 500">In credit</div><div class="big">${pkr(due.amount)}</div>` : html`<div class="big">PKR 0</div>`}${note('good', 'Nothing to pay', '#0f7a55')}`;
  if (due.kind === 'open') return html`<div class="big">${pkr(due.amount)}</div><div class="g" style="font-size: 15px; margin-top: 2px">${due.line}</div>`;
  return html`<div style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px 24px"><div><div style="font-size: 15px; font-weight: 500">To pay now</div><div class="big">${pkr(due.amount)}</div>${note('look', due.line, '#a8480a')}</div><div class="was"><div style="font-size: 20px; line-height: 1.3; font-weight: 500; letter-spacing: -.02em">${pkr(bill.payable)}</div><div class="g">if paid by ${dateName(bill.dueDate)}</div></div></div>`;
}

function Charges({ bill, hover, setHover }) {
  const [more, setMore] = useState(false), v = chargesView(bill), tip = v.strip.find((p) => p.key === hover), hide = () => setHover('');
  return html`<section role="tabpanel"><h2>${v.head}</h2><p class="g sub">${v.sub}</p>
    <div style="display: flex; justify-content: space-between; gap: 24px; margin-top: 22px">${v.halves.map(([name, amount], i) => html`<div style=${`text-align: ${i ? 'right' : 'left'}`}><div style="font-size: 26px; line-height: 1.2; font-weight: 500; letter-spacing: -.02em; font-variant-numeric: tabular-nums">${num(amount)}</div><div class="g" style="margin-top: 2px; font-size: 15px">${name}</div></div>`)}</div>
    <div style="position: relative; margin-top: 6px">${tip && html`<div role="status" class="tp" style=${`left: ${tip.middle}%; transform: translateX(-${tip.middle}%)`}><span style="font-weight: 500">${tip.name}</span><span style="display: block; color: #c9cbd1">${tip.text}</span></div>`}
      <div role="group" aria-label="What makes up the total" style="display: flex; gap: 3px">${v.strip.map((p) => html`<button type="button" key=${p.key} class="sg" aria-label=${`${p.name}: ${p.text}`} onMouseEnter=${() => setHover(p.key)} onMouseLeave=${hide} onFocus=${() => setHover(p.key)} onBlur=${hide} onClick=${() => setHover(p.key)} style=${`flex: ${p.width.toFixed(2)} 1 0`}><span style=${`background: ${p.color}; opacity: ${hover && tip && hover !== p.key ? 0.35 : 1}`}></span></button>`)}</div></div>
    ${v.rows.length > 0 && html`<h3 style="margin: 32px 0 8px; font-size: 15px; font-weight: 500">${v.listHead}</h3>
    <div>${v.rows.map((r) => html`<div key=${r.key} onMouseEnter=${() => setHover(r.key)} onMouseLeave=${hide} style=${`display: flex; justify-content: space-between; align-items: center; gap: 14px; margin: 0 -10px; padding: 13px 10px; border-top: 1px solid #ececee; background: ${hover === r.key ? '#f6f7f9' : 'transparent'}`}><div style="flex: 1; min-width: 0"><div style="display: flex; align-items: center; gap: 9px; font-size: 15px"><span aria-hidden="true" style=${`flex: none; width: 9px; height: 9px; border-radius: 50%; background: ${r.color}`}></span>${r.name}</div><div class="g" style="padding-left: 18px">${r.about}</div></div><div style="font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums">${r.amount}</div></div>`)}</div>`}
    <button type="button" class="b" onClick=${() => setMore(!more)} aria-expanded=${more} style="margin-top: 16px">${more ? 'Hide bill lines' : 'Show every line on the bill'}</button>
    ${more && html`<table class="t" style="margin-top: 14px"><tbody>${v.lines.map(([a, b]) => html`<tr><th scope="row" class="g">${a}</th><td>${b}</td></tr>`)}${v.totals.map(([a, b]) => html`<tr><th scope="row" style="font-weight: 500">${a}</th><td style="font-weight: 500">${b}</td></tr>`)}</tbody></table>`}</section>`;
}

const Key = ({ color, children }) => html`<span style="display: inline-flex; align-items: center; gap: 7px"><span aria-hidden="true" style=${`width: 10px; height: 10px; border-radius: 3px; background: ${color}`}></span>${children}</span>`;
function Usage({ bill }) {
  const v = usageView(bill);
  if (!v) return html`<section role="tabpanel"><h2>No past usage on this bill</h2><p class="g sub">The history could not be read, so there is nothing to compare.</p></section>`;
  const grid = 'display: grid; grid-template-columns: repeat(13, minmax(0, 1fr))';
  return html`<section role="tabpanel"><h2>${v.head}</h2><p class="g sub" style="margin-bottom: 14px">${v.sub}</p>
    ${v.net && html`<div class="g" style="display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 13px"><${Key} color="#2f64c6">Used more than sent back<//><${Key} color="#1a9e86">Sent back more than used<//></div>`}
    <div style=${`padding: 26px 0 ${v.net ? 24 : 0}px`}><div style=${`position: relative; ${grid}; height: ${v.height}px`}><div aria-hidden="true" style=${`position: absolute; left: 0; right: 0; top: ${v.net ? v.zero : v.average.top}px; border-top: ${v.net ? '1px solid #b9bac1' : '1.5px dashed #8b8d95'}`}></div>
      ${v.bars.map((b) => html`<div key=${b.month} title=${b.tip} role="img" aria-label=${b.tip} style="position: relative"><span style=${`position: absolute; left: 50%; transform: translateX(-50%); top: ${b.top}px; width: 76%; max-width: 22px; height: ${b.size}px; background: ${b.color}; border-radius: ${b.below ? '0 0 4px 4px' : '4px 4px 0 0'}`}></span><span style=${`position: absolute; left: 50%; transform: translateX(-50%); top: ${b.below ? b.top + b.size + 2 : b.top - 21}px; font-size: 13px; font-weight: 500; background: #fff; padding: 0 2px`}>${b.label}</span></div>`)}</div></div>
    <div class="g" aria-hidden="true" style=${`${grid}; border-top: 1px solid ${v.net ? '#ececee' : '#d9d9de'}; padding-top: 6px; font-size: 12px; text-align: center`}>${v.bars.map((b) => html`<span>${b.letter}<span class="mx">${b.rest}</span></span>`)}</div>
    ${!v.net && html`<div class="g" style="font-size: 13px; margin-top: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px"><span style="display: inline-flex; align-items: center; gap: 8px"><span aria-hidden="true" style="width: 18px; border-top: 1.5px dashed #8b8d95"></span>${v.average.text}</span>${v.unusual && html`<${Key} color="#e7b08f">Unusually high<//>`}</div>`}</section>`;
}

const Mark = { paid: html`<${Icon} name="tick" size="20" color="#12a36d" width="1.6" />`, none: html`<${Dot} kind="bad" size="20" />`, part: html`<${Dot} kind="look" size="20" />`, credit: html`<${Dot} kind="none" size="20" />` };
function Payments({ bill }) {
  const due = dueState(bill), credit = due.kind === 'credit', v = paymentsView(bill), steps = credit || due.kind === 'unknown' ? [] : paySteps(bill), most = Math.max(0, ...bill.late.map((s) => s.surcharge ?? 0));
  return html`<section role="tabpanel"><h2 style="margin-bottom: 10px">${credit ? 'No late surcharge on this bill' : due.kind === 'unknown' ? 'The amount could not be read' : most ? `Paying late adds up to ${pkr(most)}` : 'No late surcharge is printed'}</h2>
    ${credit && html`<p class="g sub">Nothing is due, so nothing can be paid late.</p>`}
    ${steps.map((s, i) => html`<div style="display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 72px; border-bottom: 1px solid #f1f1f3"><div><div style="font-size: 15px; font-weight: 500">${s.when}${due.step === i && html`<span class="g tag">Applies today</span>`}</div><div class="g">${s.extra}</div></div><div style="font-size: 20px; font-weight: 500; letter-spacing: -.02em; white-space: nowrap">${s.amount}</div></div>`)}
    ${due.kind === 'overdue' && html`<p class="g" style="margin-top: 14px">Billdesk can't see payments, so first check that the bill hasn't been paid.</p>`}
    <h2 style="margin-top: 40px">${v.head}</h2><p class="g sub">${v.note}</p>
    ${v.cells.length > 0 && html`<ul class="pm" style=${`grid-template-columns: repeat(${v.cells.length}, minmax(0, ${v.cells.length > 6 ? '1fr' : '64px'}))${v.cells.length > 6 ? '' : '; width: fit-content'}`}>${v.cells.map((c) => html`<li title=${c.tip} aria-label=${c.tip}>${Mark[c.state]}<span class="g" style="font-size: 12px">${c.month}</span></li>`)}</ul>`}</section>`;
}

/** A strip cut from the photo, so a reading can be compared without opening the bill. */
function Cut({ item, box, label }) {
  if (!box) return html`<p class="g" style="margin-top: 12px">Open the original bill to compare it.</p>`;
  const [l, t, r, b] = [Math.max(0, box[0] - 0.03), Math.max(0, box[1] - 0.008), Math.min(1, box[2] + 0.03), Math.min(1, box[3] + 0.008)], w = r - l, h = b - t;
  return html`<div role="img" aria-label=${`Cut from the bill: ${label}`} style=${`position: relative; overflow: hidden; width: 100%; max-width: ${Math.min(100, w * 160)}%; aspect-ratio: ${(w * item.width) / (h * item.height)}; margin-top: 14px; border-radius: 10px`}><img src=${item.src} alt="" style=${`position: absolute; max-width: none; width: ${100 / w}%; left: ${(-l / w) * 100}%; top: ${(-t / h) * 100}%; height: auto`} /></div>`;
}

function Confirm({ item, ask, onChange }) {
  const [typed, setTyped] = useState(num(item.bill[ask.key])), value = Number(typed.replace(/,/g, '')), valid = typed.trim() !== '' && Number.isFinite(value), test = valid ? tryValue(item.bill, ask.key, value) : null;
  const save = (e) => { e.preventDefault(); if (valid) onChange({ bill: test.next, confirmed: { ...item.confirmed, [ask.key]: value } }); };
  return html`<form onSubmit=${save} class="cf"><h2>Please confirm one reading</h2><p class="g sub">${ask.why}</p><${Cut} item=${item} box=${item.places?.fields?.[ask.key]} label=${ask.name.toLowerCase()} />
    <label for="fx" style="display: block; margin-top: 16px; font-weight: 500">${ask.name}</label><div style="display: flex; gap: 8px; margin-top: 6px"><input id="fx" class="in" inputmode="decimal" autocomplete="off" value=${typed} onInput=${(e) => setTyped(e.target.value)} aria-describedby="fxs" style="flex: 1; min-width: 0" /><button type="submit" class="p" disabled=${!valid}>Confirm</button></div>
    <p id="fxs" role="status" style=${`margin-top: 8px; color: ${!valid || test.ok === false ? '#a8480a' : test.ok ? '#0f7a55' : '#5f6169'}`}>${valid ? test.text : 'Type the amount as a number.'}</p></form>`;
}

function Checks({ item, onChange, setHover }) {
  const { bill, confirmed = {} } = item, v = checksView(bill), [ask] = toConfirm(item), done = bill.unsure.filter((u) => u.key in confirmed);
  const redo = (key) => { const { [key]: gone, ...rest } = confirmed; onChange({ confirmed: rest }); };
  return html`<section role="tabpanel">${ask && html`<${Confirm} key=${ask.key} item=${item} ask=${ask} onChange=${onChange} />`}
    ${done.map((u) => html`<div class="g" style="display: flex; align-items: center; gap: 12px; margin: -10px 0 18px">${u.name} confirmed as ${num(confirmed[u.key])}<button type="button" class="vb" style="margin: 0" onClick=${() => redo(u.key)}>Change</button></div>`)}
    <h2>${v.head}</h2>${reviewNotes(bill).map((n) => html`<p class="g sub">${n}</p>`)}
    <div style="margin-top: 12px">${v.checks.map((c) => html`<div key=${c.key} onMouseEnter=${() => setHover(`check:${c.key}`)} onMouseLeave=${() => setHover('')} style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 16px; padding: 14px 0; border-bottom: 1px solid #f1f1f3"><div style="flex: 1 1 260px"><div style="font-size: 15px; font-weight: 500">${c.name}</div><div class="g" style="font-variant-numeric: tabular-nums">${c.working}</div></div><span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 500; color: #45474d"><${Dot} kind=${c.dot} size="16" />${c.result}</span></div>`)}</div></section>`;
}

function Meter({ bill }) {
  const v = meterFacts(bill);
  return html`<section role="tabpanel"><h2>${v.head}</h2><p class="g sub" style="margin-bottom: 8px">${v.note}</p><table class="t"><tbody>${v.rows.map(([a, b]) => html`<tr><th scope="row" class="g" style="padding-right: 16px">${a}</th><td>${b}</td></tr>`)}</tbody></table></section>`;
}

/** Boxes to draw on the photo for whatever is being looked at. */
function spotsFor({ places }, tab, hover) {
  if (!places) return [];
  if (hover) return places[hover.replace('check:', '')] ?? [];
  return { charges: ['elec', 'fixed', 'fuel', 'other', 'tax', 'due'], usage: ['units'], meter: ['units'], payments: ['payable', 'late'], checks: ['bill'] }[tab].flatMap((k) => places[k] ?? []);
}

function Photo({ item, spots, onClose, onRemove }) {
  const [zoom, setZoom] = useState(false), close = useRef(), pc = (v) => `${(v * 100).toFixed(2)}%`;
  useEffect(() => { close.current?.focus({ preventScroll: true }); }, []);
  return html`<aside class="bp" aria-label="Original bill" onKeyDown=${(e) => e.key === 'Escape' && onClose()}><div class="bh"><h2 style="flex: 1; font-size: 18px">Original bill</h2><button type="button" class="ed" onClick=${() => setZoom(!zoom)}>${zoom ? 'Fit' : 'Zoom in'}</button><button type="button" ref=${close} class="ed" aria-label="Close bill" onClick=${onClose} style="min-width: 44px; justify-content: center"><${Icon} name="close" width="1.5" /></button></div>
    <div class="bs"><div style=${`position: relative; width: ${zoom ? 180 : 100}%`}><img src=${item.src} alt=${`${title(item)} bill`} style=${`display: block; width: 100%; height: auto; aspect-ratio: ${item.width} / ${item.height}; border-radius: 6px`} />${spots.map(([l, t, r, b]) => html`<div aria-hidden="true" class="sp" style=${`left: ${pc(l)}; top: ${pc(t)}; width: ${pc(r - l)}; height: ${pc(b - t)}`}></div>`)}</div>
      <button type="button" class="vb" style="margin-top: 14px" onClick=${onRemove}>Remove this bill</button></div></aside>`;
}

export function BillScreen({ items, current, ai, find, menu, side, setSide, onPick, onChange, onRemove, onConnect }) {
  const item = items.find((i) => i.id === current) ?? items[0], [tab, setTab] = useState('charges'), [panel, setPanel] = useState('ask'), [hover, setHover] = useState(''), before = useRef({ panel: 'ask', side: true });
  const { bill } = item, points = openPoints(item), change = (part) => onChange(item.id, part);
  useEffect(() => { setHover(''); setTab('charges'); }, [item.id]);
  const showPhoto = () => { before.current = { panel, side }; setPanel('photo'); setSide(false); };
  const hidePhoto = () => { setPanel(before.current.panel); setSide(before.current.side); };
  const keys = (e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); const i = (TABS.findIndex(([k]) => k === tab) + step + TABS.length) % TABS.length; e.currentTarget.children[i].focus(); setTab(TABS[i][0]); };
  const View = { charges: Charges, usage: Usage, payments: Payments, checks: Checks, meter: Meter }[tab];
  return html`<div class=${side || find ? 'app' : 'app mini'}><${BillList} items=${items} current=${item.id} find=${find} open=${menu} onPick=${onPick} />
    <div style="min-width: 0"><div class=${{ photo: 'two open', none: 'two solo', ask: 'two' }[panel]}><main class="bill"><h1 class="hid">${title(item)}, ${caseStatus(bill)}</h1>
      <div class="row" style="gap: 12px 16px; margin-bottom: 24px"><span style="position: relative; flex: none; width: 44px; height: 44px"><${Logo} provider=${bill.provider} size="44" /><span role="img" aria-label="Electricity bill" title="Electricity bill" style="position: absolute; right: -5px; bottom: -5px; width: 20px; height: 20px; border-radius: 50%; background: #2f64c6; border: 2px solid #fff; display: grid; place-items: center"><svg width="12" height="12" viewBox="0 0 10 10" fill="#fff"><path d="M5.9.4 1.6 5.7h2.8L3.9 9.6l4.5-5.5H5.5z" /></svg></span></span>
        <div style="line-height: 1.4; flex: 1; min-width: 0"><div style="font-size: 15px; font-weight: 500">${companyName(bill.provider)}</div><div class="g">Electricity bill${bill.month ? `, ${monthName(bill.month)}` : ''}</div></div>
        <span class="ln">${panel === 'none' && html`<button type="button" class="vb" onClick=${() => setPanel('ask')}>Reply to customer</button>`}<button type="button" class="vb" onClick=${panel === 'photo' ? hidePhoto : showPhoto} aria-expanded=${panel === 'photo'}>${panel === 'photo' ? 'Hide bill' : 'View bill'}</button></span></div>
      <${Header} bill=${bill} />
      <div role="tablist" aria-label="Bill information" onKeyDown=${keys} class="tl" style="margin-top: 22px">${TABS.map(([k, label]) => html`<button type="button" role="tab" key=${k} onClick=${() => setTab(k)} aria-selected=${k === tab} tabindex=${k === tab ? 0 : -1} style=${`color: ${k === tab ? '#191919' : '#5c5c5c'}; border-bottom: 1.5px solid ${k === tab ? '#191919' : 'transparent'}`}>${label}${k === 'checks' && points > 0 && html`<span class="g tag">${points} to check</span>`}</button>`)}</div>
      <div style="padding-top: 28px"><${View} key=${item.id} item=${item} bill=${bill} hover=${hover} setHover=${setHover} onChange=${change} /></div></main>
      ${panel === 'photo' && html`<${Photo} item=${item} spots=${spotsFor(item, tab, hover)} onClose=${hidePhoto} onRemove=${() => { hidePhoto(); onRemove(item.id); }} />`}
      ${panel === 'ask' && html`<${AnswerPanel} key=${item.id} item=${item} ai=${ai} onChange=${change} onTab=${setTab} onClose=${() => { before.current.panel = 'none'; setPanel('none'); }} onConnect=${onConnect} />`}
    </div></div></div>`;
}
