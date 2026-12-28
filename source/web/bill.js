// The bill screen: the amount due, the tabs, and the photo or reply beside them. Its parts are in the bill-*.js files.
import { useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, Dot, Logo, companyName } from './ui.js';
import { AnswerPanel } from './reply.js';
import { BillList } from './bill-list.js';
import { Photo, spotsFor } from './bill-photo.js';
import { Charges, Usage, Payments, Checks, Meter } from './bill-tabs.js';
import { dueState, openPoints, title } from './view.js';
import { dateName, monthName, pkr } from '../core/format.js';
import { caseStatus } from '../core/checks.js';

const TABS = [
  ['charges', 'Charges'],
  ['usage', 'Usage'],
  ['payments', 'Payments'],
  ['checks', 'Checks'],
  ['meter', 'Meter']
];

function Header({ bill }) {
  const due = dueState(bill),
    note = (kind, text, color) =>
      html`<div
        style=${`display: flex; align-items: center; gap: 7px; margin-top: 4px; font-size: 16px; font-weight: 500; color: ${color}`}
      >
        <${Dot} kind=${kind} />${text}
      </div>`;
  if (due.kind === 'unknown')
    return html`<div class="big" style="font-size: 30px">Amount not readable</div>
      ${note('look', 'Look for it on the original bill', 'var(--warn)')}`;
  if (due.kind === 'credit')
    return html`${
      due.amount
        ? html`<div style="font-size: 15px; font-weight: 500">In credit</div>
            <div class="big">${pkr(due.amount)}</div>`
        : html`<div class="big">PKR 0</div>`
    }${note('good', 'Nothing to pay', 'var(--good2)')}`;
  if (due.kind === 'paid')
    return html`<div class="big">${pkr(due.amount)}</div>
      ${note('good', 'Paid, going by the stamp on the bill', 'var(--good2)')}`;
  if (due.kind === 'open')
    return html`<div class="big">${pkr(due.amount)}</div>
      <div class="g" style="font-size: 15px; margin-top: 2px">${due.line}</div>`;
  return html`<div
    style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px 24px"
  >
    <div>
      <div style="font-size: 15px; font-weight: 500">To pay now</div>
      <div class="big">${pkr(due.amount)}</div>
      ${note('look', due.line, 'var(--warn)')}
    </div>
    <div class="was">
      <div style="font-size: 20px; line-height: 1.3; font-weight: 500; letter-spacing: -.02em">
        ${pkr(bill.payable)}
      </div>
      <div class="g">if paid by ${dateName(bill.dueDate)}</div>
    </div>
  </div>`;
}

export function BillScreen({ items, current, ai, find, menu, side, setSide, onPick, onChange, onRemove, onConnect }) {
  const item = items.find((i) => i.id === current) ?? items[0],
    [tab, setTab] = useState('charges'),
    [panel, setPanel] = useState('ask'),
    [hover, setHover] = useState(''),
    [at, setAt] = useState(null),
    before = useRef({ panel: 'ask', side: true });
  // A closing panel stays on the page until it has slid away.
  const [last, setLast] = useState(panel),
    shown = panel === 'none' ? last : panel;
  useEffect(() => {
    if (panel !== 'none') return setLast(panel);
    const wait = setTimeout(() => setLast('none'), 260);
    return () => clearTimeout(wait);
  }, [panel]);
  const { bill } = item,
    points = openPoints(item),
    change = (part) => onChange(item.id, part);
  useEffect(() => {
    setHover('');
    setTab('charges');
    setAt(null);
  }, [item.id]);
  // The part that was clicked stays marked after the mouse leaves it, until the tab changes.
  useEffect(() => {
    setAt((now) => (now?.key ? { box: now.box } : now));
  }, [tab]);
  const showPhoto = (box, key) => {
    setAt(box ? { box, key } : null);
    if (panel === 'photo') return;
    before.current = { panel, side };
    setPanel('photo');
    setSide(false);
  };
  const hidePhoto = () => {
    setPanel(before.current.panel);
    setSide(before.current.side);
  };
  const keys = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (TABS.findIndex(([k]) => k === tab) + step + TABS.length) % TABS.length;
    e.currentTarget.children[i].focus();
    setTab(TABS[i][0]);
  };
  const View = { charges: Charges, usage: Usage, payments: Payments, checks: Checks, meter: Meter }[tab];
  return html`<div class=${side || find ? 'app' : 'app mini'}>
    <${BillList} items=${items} current=${item.id} find=${find} open=${menu} mini=${!side && !find} onPick=${onPick} />
    <div style="min-width: 0">
      <div class=${{ photo: 'two open', none: 'two solo', ask: 'two' }[panel]}>
        <main class="bill" key=${item.id}>
          <h1 class="hid">${title(item)}, ${caseStatus(bill)}</h1>
          <div class="row" style="gap: 12px 16px; margin-bottom: 24px">
            <span style="position: relative; flex: none; width: 44px; height: 44px"
              ><${Logo} provider=${bill.provider} size="44" /><span
                role="img"
                aria-label="Electricity bill"
                style="position: absolute; right: -5px; bottom: -5px; width: 20px; height: 20px; border-radius: 50%; background: var(--blue); border: 2px solid var(--bg); display: grid; place-items: center"
                ><svg width="12" height="12" viewBox="0 0 10 10" fill="#fff">
                  <path d="M5.9.4 1.6 5.7h2.8L3.9 9.6l4.5-5.5H5.5z" /></svg></span
            ></span>
            <div style="line-height: 1.4; flex: 1; min-width: 0">
              <div style="font-size: 15px; font-weight: 500">${companyName(bill.provider)}</div>
              <div class="g">Electricity bill${bill.month ? `, ${monthName(bill.month)}` : ''}</div>
            </div>
            <span class="ln"
              >${panel === 'none' && html`<button type="button" class="vb" onClick=${() => setPanel('ask')}>Reply to customer</button>`}<button
                type="button"
                class="vb"
                onClick=${() => (panel === 'photo' ? hidePhoto() : showPhoto())}
                aria-expanded=${panel === 'photo'}
              >
                ${panel === 'photo' ? 'Hide bill' : 'View bill'}
              </button></span
            >
          </div>
          <${Header} bill=${bill} />
          <div role="tablist" aria-label="Bill information" onKeyDown=${keys} class="tl" style="margin-top: 22px">
            ${TABS.map(([k, label]) => html`<button type="button" role="tab" key=${k} id=${k === tab ? 'tab-now' : undefined} aria-controls="tp" onClick=${() => setTab(k)} aria-selected=${k === tab} tabindex=${k === tab ? 0 : -1} style=${`color: ${k === tab ? 'var(--ink)' : 'var(--ink2)'}; border-bottom: 1.5px solid ${k === tab ? 'var(--ink)' : 'transparent'}`}>${label}${k === 'checks' && points > 0 && html`<span class="g tag">${points} to check</span>`}</button>`)}
          </div>
          <div style="padding-top: 28px">
            <${View}
              key=${item.id}
              item=${item}
              bill=${bill}
              hover=${hover}
              setHover=${setHover}
              onChange=${change}
              open=${panel === 'photo'}
              onOpen=${showPhoto}
            />
          </div>
        </main>
        ${
          shown === 'photo' &&
          html`<${Photo}
            item=${item}
            spots=${spotsFor(item, tab, hover || at?.key)}
            at=${at}
            onClose=${hidePhoto}
            onRemove=${() => {
              hidePhoto();
              onRemove(item.id);
            }}
          />`
        }
        ${
          shown === 'ask' &&
          html`<${AnswerPanel}
            leaving=${panel === 'none'}
            key=${item.id}
            item=${item}
            ai=${ai}
            onChange=${change}
            onTab=${setTab}
            onClose=${() => {
              before.current.panel = 'none';
              setPanel('none');
            }}
            onConnect=${onConnect}
          />`
        }
      </div>
    </div>
  </div>`;
}
