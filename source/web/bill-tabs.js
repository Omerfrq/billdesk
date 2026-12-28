// The five tabs of a bill: charges, usage, payments, checks and meter.
import { useEffect, useState } from '/vendor/hooks.js';
import { html, tip, Dot, TipCard } from './ui.js';
import { Cut } from './bill-photo.js';
import { around, linesBox, spotFor } from '../core/places.js';
import {
  chargesView,
  checksView,
  dueState,
  meterFacts,
  paySteps,
  paymentsView,
  toConfirm,
  tryValue,
  usageView
} from './view.js';
import { num, pkr } from '../core/format.js';
import { reviewNotes } from '../core/checks.js';

/**
 * With the original bill open, pointing at something marks it on the photo, and clicking goes there.
 * With it closed, these add nothing. `point` is for the row, `name` the button in it for keyboards, `bar` a chart's bar.
 */
function finder({ item, setHover, open, onOpen }) {
  const go = (key) => onOpen(spotFor(item.places, key), key),
    mark = (key) => ({ onMouseEnter: () => setHover(key), onMouseLeave: () => setHover('') });
  return {
    point: (key) => (open ? { class: 'go', onClick: () => go(key), ...mark(key) } : {}),
    name: (key, text) =>
      open
        ? html`<button type="button" class="gn" onFocus=${() => setHover(key)} onBlur=${() => setHover('')}>
            ${text}<span class="hid">. Show on the bill</span>
          </button>`
        : text,
    bar: (key, text) =>
      open
        ? {
            role: 'button',
            tabindex: 0,
            class: 'col go',
            'aria-label': `${text}. Show on the bill`,
            onClick: () => go(key),
            onKeyDown: (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                go(key);
              }
            },
            onFocus: () => setHover(key),
            onBlur: () => setHover(''),
            ...mark(key)
          }
        : { role: 'img', class: 'col', 'aria-label': text }
  };
}

/** One section of the bill as the app read it: its lines, then its printed total. */
const LineTable = ({ name, rows, total }) =>
  html`<table class="t lt">
    <caption>
      ${name}
    </caption>
    <tbody>
      ${rows.map(
        ([label, amount]) =>
          html`<tr>
            <th scope="row" class="g">${label}</th>
            <td>${amount}</td>
          </tr>`
      )}${
        total &&
        html`<tr class="tl2">
          <th scope="row">${total[0]}</th>
          <td>${total[1]}</td>
        </tr>`
      }
    </tbody>
  </table>`;

export function Charges({ item, bill, hover, setHover, open, onOpen }) {
  const [more, setMore] = useState(false),
    v = chargesView(bill),
    source = linesBox(item.places),
    over = v.strip.find((p) => p.key === hover),
    hide = () => setHover('');
  // With the original bill open, clicking a part goes to where it is printed.
  const go = (key) => {
      setHover(key);
      if (open) onOpen(spotFor(item.places, key), key);
    },
    look = open ? '; cursor: zoom-in' : '';
  return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
    <h2>${v.head}</h2>
    <p class="g sub">${v.sub}</p>
    <div style="display: flex; justify-content: space-between; gap: 24px; margin-top: 22px">
      ${v.halves.map(
        ([name, amount], i) =>
          html`<div style=${`text-align: ${i ? 'right' : 'left'}`}>
            <div
              style="font-size: 26px; line-height: 1.2; font-weight: 500; letter-spacing: -.02em; font-variant-numeric: tabular-nums"
            >
              ${num(amount)}
            </div>
            <div class="g" style="margin-top: 2px; font-size: 15px">${name}</div>
          </div>`
      )}
    </div>
    <div style="position: relative; margin-top: 6px">
      ${over && html`<div role="status" class="tp tc" style=${`left: ${over.middle}%; transform: translateX(-${over.middle}%)`}><${TipCard} name=${over.name} rows=${[[over.color, ...over.text.split(', ').reverse()]]} /></div>`}
      <div role="group" aria-label="What makes up the total" style="display: flex; gap: 3px">
        ${v.strip.map((p) => html`<button type="button" key=${p.key} class="sg" aria-label=${`${p.name}: ${p.text}${open ? '. Show on the bill' : ''}`} onMouseEnter=${() => setHover(p.key)} onMouseLeave=${hide} onFocus=${() => setHover(p.key)} onBlur=${hide} onClick=${() => go(p.key)} style=${`flex: ${p.width.toFixed(2)} 1 0${look}`}><span style=${`background: ${p.color}; opacity: ${hover && over && hover !== p.key ? 0.35 : 1}`}></span></button>`)}
      </div>
    </div>
    ${
      v.rows.length > 0 &&
      html`<h3 style="margin: 32px 0 8px; font-size: 15px; font-weight: 500">${v.listHead}</h3>
        <div>
          ${v.rows.map(
            (r) =>
              html`<div
                key=${r.key}
                onMouseEnter=${() => setHover(r.key)}
                onMouseLeave=${hide}
                onClick=${open ? () => go(r.key) : undefined}
                style=${`display: flex; justify-content: space-between; align-items: center; gap: 14px; margin: 0 -10px; padding: 13px 10px; border-top: 1px solid var(--line); background: ${hover === r.key ? 'var(--hover)' : 'transparent'}${look}`}
              >
                <div style="flex: 1; min-width: 0">
                  <div style="display: flex; align-items: center; gap: 9px; font-size: 15px">
                    <span
                      aria-hidden="true"
                      style=${`flex: none; width: 9px; height: 9px; border-radius: 50%; background: ${r.color}`}
                    ></span
                    >${r.name}
                  </div>
                  <div class="g" style="padding-left: 18px">${r.about}</div>
                </div>
                <div style="font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums">${r.amount}</div>
              </div>`
          )}
        </div>`
    }
    ${
      source &&
      html`<figure class="cp" style="margin-top: 32px">
        <h3 style="margin: 0; font-size: 15px; font-weight: 500">As printed on the bill</h3>
        <${Cut}
          item=${item}
          box=${source}
          label="the charges and taxes"
          side=${0.012}
          edge=${-0.001}
          onOpen=${onOpen}
        />
      </figure>`
    }
    ${v.lineCount > 0 && html`<button type="button" class="b" onClick=${() => setMore(!more)} aria-expanded=${more} style="margin-top: 16px">${more ? 'Hide the table' : source ? 'Show as a table' : `Show all ${v.lineCount} lines`}</button>`}
    ${more && v.tables.map((t) => html`<${LineTable} key=${t.name} ...${t} />`)}
  </section>`;
}

const Key = ({ color, children }) =>
  html`<span style="display: inline-flex; align-items: center; gap: 7px"
    ><span aria-hidden="true" style=${`width: 10px; height: 10px; border-radius: 3px; background: ${color}`}></span
    >${children}</span
  >`;

export function Usage({ item, bill, setHover, open, onOpen }) {
  const v = usageView(bill),
    find = finder({ item, setHover, open, onOpen });
  if (!v)
    return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
      <h2>No past usage on this bill</h2>
      <p class="g sub">The history could not be read, so there is nothing to compare.</p>
    </section>`;
  const grid = 'display: grid; grid-template-columns: repeat(13, minmax(0, 1fr))';
  return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
    <h2>${v.head}</h2>
    <p class="g sub" style="margin-bottom: 14px">${v.sub}</p>
    ${v.net && html`<div class="g" style="display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 13px"><${Key} color="var(--blue)">Used more than sent back<//><${Key} color="var(--c-tax)">Sent back more than used<//></div>`}
    <div style=${`padding: 26px 0 ${v.net ? 24 : 0}px`}>
      <div style=${`position: relative; ${grid}; height: ${v.height}px`}>
        <div
          aria-hidden="true"
          style=${`position: absolute; left: 0; right: 0; top: ${v.net ? v.zero : v.average.top}px; border-top: ${v.net ? '1px solid var(--edge)' : '1.5px dashed var(--faint)'}`}
        ></div>
        ${v.bars.map(
          (b) =>
            html`<div
              key=${b.month}
              ...${tip(
                b.name,
                b.facts.map(([, ...f], i) => [i ? '' : b.color, ...f])
              )}
              ...${find.bar(b.month === bill.month && !item.places?.history?.bars ? 'units' : `usage:${b.month}`, b.tip)}
              style="position: relative"
            >
              <span
                data-at
                style=${`position: absolute; left: 50%; transform: translateX(-50%); top: ${b.top}px; width: 76%; max-width: 22px; height: ${b.size}px; background: ${b.color}; border-radius: ${b.below ? '0 0 4px 4px' : '4px 4px 0 0'}`}
              ></span
              ><span
                style=${`position: absolute; left: 50%; transform: translateX(-50%); top: ${b.below ? b.top + b.size + 2 : b.top - 21}px; font-size: 13px; font-weight: 500; background: var(--bg); padding: 0 2px`}
                >${b.label}</span
              >
            </div>`
        )}
      </div>
    </div>
    <div
      class="g"
      aria-hidden="true"
      style=${`${grid}; border-top: 1px solid ${v.net ? 'var(--line)' : 'var(--edge)'}; padding-top: 6px; font-size: 12px; text-align: center`}
    >
      ${v.bars.map((b) => html`<span>${b.letter}<span class="mx">${b.rest}</span></span>`)}
    </div>
    ${
      !v.net &&
      html`<div
        class="g"
        style="font-size: 13px; margin-top: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px"
      >
        <span style="display: inline-flex; align-items: center; gap: 8px"
          ><span aria-hidden="true" style="width: 18px; border-top: 1.5px dashed var(--faint)"></span
          >${v.average.text}</span
        >${v.unusual && html`<${Key} color="var(--odd)">Unusually high<//>`}
      </div>`
    }
  </section>`;
}

const PAID = {
    paid: ['good', 'Paid'],
    none: ['bad', 'No payment'],
    part: ['look', 'Paid in part'],
    credit: ['none', 'In credit']
  },
  LATEST = 6;

/** Past bills by year, newest first. A long history starts with the latest months. */
function PaymentTable({ cells, find }) {
  const [all, setAll] = useState(false),
    long = cells.length > LATEST + 2,
    shown = [...cells].reverse().slice(0, long && !all ? LATEST : cells.length),
    years = [...new Set(shown.map((c) => c.year))];
  return html`<table class="pt">
      ${years.map(
        (year, i) =>
          html`<tbody key=${year}>
            <tr>
              <th scope="rowgroup">${year}</th>
              ${
                i
                  ? html`<td colspan="3"></td>`
                  : html`<th scope="col">Billed</th>
                      <th scope="col">Paid</th>
                      <th scope="col"><span class="hid">Status</span></th>`
              }
            </tr>
            ${shown
              .filter((c) => c.year === year)
              .map(
                (c) =>
                  html`<tr key=${c.month} ...${find.point(`paid:${c.month}`)}>
                    <th scope="row">${find.name(`paid:${c.month}`, c.name)}</th>
                    <td class="g">${c.billed}</td>
                    <td>${c.paid}</td>
                    <td>
                      <span><${Dot} kind=${PAID[c.state][0]} size="16" />${PAID[c.state][1]}</span>
                    </td>
                  </tr>`
              )}
          </tbody>`
      )}
    </table>
    ${long && html`<button type="button" class="b" onClick=${() => setAll(!all)} aria-expanded=${all} style="margin-top: 16px">${all ? `Show the latest ${LATEST}` : `Show all ${cells.length} months`}</button>`}`;
}

export function Payments({ item, bill, setHover, open, onOpen }) {
  const find = finder({ item, setHover, open, onOpen }),
    due = dueState(bill),
    credit = due.kind === 'credit',
    v = paymentsView(bill),
    steps = credit || due.kind === 'unknown' ? [] : paySteps(bill),
    most = Math.max(0, ...bill.late.map((s) => s.surcharge ?? 0));
  return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
    <h2 style="margin-bottom: 10px">
      ${credit ? 'No late surcharge on this bill' : due.kind === 'unknown' ? 'The amount could not be read' : most ? `Paying late adds up to ${pkr(most)}` : 'No late surcharge is printed'}
    </h2>
    ${credit && html`<p class="g sub">Nothing is due, so nothing can be paid late.</p>`}
    ${steps.map(
      (s, i) =>
        html`<div
          ...${find.point(`step:${i}`)}
          style="display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 72px; border-bottom: 1px solid var(--on)"
        >
          <div>
            <div style="font-size: 15px; font-weight: 500">
              ${find.name(`step:${i}`, s.when)}${due.step === i && html`<span class="g tag">Applies today</span>`}
            </div>
            <div class="g">${s.extra}</div>
          </div>
          <div style="font-size: 20px; font-weight: 500; letter-spacing: -.02em; white-space: nowrap">${s.amount}</div>
        </div>`
    )}
    ${due.kind === 'paid' && html`<p class="g" style="margin-top: 14px">The bill has a PAID stamp for ${pkr(bill.paidStamp.amount)}, so nothing more is due.</p>`}
    ${due.kind === 'overdue' && html`<p class="g" style="margin-top: 14px">Billdesk can't see payments, so first check that the bill hasn't been paid.</p>`}
    <h2 style="margin-top: 40px">${v.head}</h2>
    <p class="g sub">${v.note}</p>
    ${v.cells.length > 0 && html`<${PaymentTable} cells=${v.cells} find=${find} />`}
  </section>`;
}

function Confirm({ item, ask, onChange, onOpen }) {
  const [typed, setTyped] = useState(num(item.bill[ask.key])),
    value = Number(typed.replace(/,/g, '')),
    valid = typed.trim() !== '' && Number.isFinite(value),
    test = valid ? tryValue(item.bill, ask.key, value) : null;
  const save = (e) => {
    e.preventDefault();
    if (valid) onChange({ bill: test.next, confirmed: { ...item.confirmed, [ask.key]: value } });
  };
  return html`<form onSubmit=${save} class="cf">
    <h2>Please confirm one reading</h2>
    <p class="g sub">${ask.why}</p>
    <${Cut} item=${item} box=${item.places?.fields?.[ask.key]} label=${ask.name.toLowerCase()} onOpen=${onOpen} />
    <label for="fx" style="display: block; margin-top: 16px; font-weight: 500">${ask.name}</label>
    <div style="display: flex; gap: 8px; margin-top: 6px">
      <input
        id="fx"
        class="in"
        inputmode="decimal"
        autocomplete="off"
        value=${typed}
        onInput=${(e) => setTyped(e.target.value)}
        aria-describedby="fxs"
        style="flex: 1; min-width: 0"
      /><button type="submit" class="p" disabled=${!valid}>Confirm</button>
    </div>
    <p
      id="fxs"
      role="status"
      style=${`margin-top: 8px; color: ${!valid || test.ok === false ? 'var(--warn)' : test.ok ? 'var(--good2)' : 'var(--grey)'}`}
    >
      ${valid ? test.text : 'Type the amount as a number.'}
    </p>
  </form>`;
}

/** The lines of one check added up, next to where they are printed on the bill. */
function Working({ item, check, onOpen }) {
  const { key, name, rows, ours, shown, dot, working } = check,
    box = around(item.places?.[key] ?? []);
  const amount = (v, i) => (i ? `${v < 0 ? '−' : '+'} ${num(Math.abs(v))}` : num(v).replace('-', '−'));
  return html`<div class="fade">
    <h3 style="margin: 0; font-size: 15px; font-weight: 500">
      ${{ units: 'How the units add up', charges: 'How the charges add up', taxes: 'How the taxes add up', bill: 'How the bill adds up' }[key]}
    </h3>
    ${
      box &&
      html`<figure class="cp">
        <${Cut} item=${item} box=${box} label=${name.toLowerCase()} side=${0.012} edge=${-0.002} onOpen=${onOpen} />
        <figcaption class="g">From the bill photo</figcaption>
      </figure>`
    }
    <div style="padding-top: 8px">
      ${
        rows.length
          ? html`${rows.map(([label, v], i) => html`<div class="ad"><span class="g">${label}</span><span>${amount(v, i)}</span></div>`)}
              <div class="ad tt1"><span>Our total</span><span>${num(ours).replace('-', '−')}</span></div>
              <div class="ad" style="font-weight: 500">
                <span>Printed on the bill</span
                ><span style="display: flex; align-items: center; gap: 7px"
                  ><${Dot} kind=${dot} size="16" />${num(shown).replace('-', '−')}</span
                >
              </div>`
          : html`<p class="g">${working}.</p>`
      }
    </div>
  </div>`;
}

export function Checks({ item, onChange, onOpen, setHover }) {
  const { bill, confirmed = {} } = item,
    v = checksView(bill),
    [ask] = toConfirm(item),
    done = bill.unsure.filter((u) => u.key in confirmed),
    by = Object.fromEntries(v.checks.map((c) => [c.key, c]));
  const [on, setOn] = useState(v.checks.find((c) => c.dot === 'look')?.key ?? 'charges');
  // While the original bill is open, mark the numbers of the chosen check on it.
  useEffect(() => {
    setHover(`check:${on}`);
    return () => setHover('');
  }, [on]);
  const redo = (key) => {
    const { [key]: gone, ...rest } = confirmed;
    onChange({ confirmed: rest });
  };
  const pick = (key, label = by[key].name) =>
    html`<button
      type="button"
      class=${key === 'units' ? 'eq un' : 'eq'}
      onClick=${() => setOn(key)}
      aria-pressed=${on === key}
    >
      <b>${by[key].shown === null ? 'Not shown' : num(by[key].shown).replace('-', '−')}</b
      ><span class="g"
        ><${Dot} kind=${by[key].dot} size="15" />${label}<span class="hid">, ${by[key].result}</span></span
      >
    </button>`;
  return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
    ${ask && html`<${Confirm} key=${ask.key} item=${item} ask=${ask} onChange=${onChange} onOpen=${onOpen} />`}
    ${done.map((u) => html`<div class="g" style="display: flex; align-items: center; gap: 12px; margin: -10px 0 18px">${u.name} confirmed as ${num(confirmed[u.key])}<button type="button" class="vb" style="margin: 0" onClick=${() => redo(u.key)}>Change</button></div>`)}
    <h2>${v.head}</h2>
    ${reviewNotes(bill).map((n) => html`<p class="g sub">${n}</p>`)}
    <div class="ck">
      <div class="es">
        ${pick('charges')}<i>+</i>${pick('taxes')}<i>${by.bill.dot === 'look' ? '≠' : '='}</i>${pick('bill')}
      </div>
      ${pick('units', 'Units from the meter')}<${Working} key=${on} item=${item} check=${by[on]} onOpen=${onOpen} />
    </div>
  </section>`;
}

export function Meter({ bill }) {
  const v = meterFacts(bill);
  return html`<section role="tabpanel" id="tp" aria-labelledby="tab-now">
    <h2>${v.head}</h2>
    <p class="g sub" style="margin-bottom: 8px">${v.note}</p>
    <table class="t">
      <tbody>
        ${v.rows.map(
          ([a, b]) =>
            html`<tr>
              <th scope="row" class="g" style="padding-right: 16px">${a}</th>
              <td>${b}</td>
            </tr>`
        )}
      </tbody>
    </table>
  </section>`;
}
