// The list of bills at the side, split by status.
import { html, tip, Dot, Logo, companyName, shortName } from './ui.js';
import { status, title } from './view.js';
import { dateName, dateShort, monthName, num, pkr } from '../core/format.js';

export function BillList({ items, current, find, open, mini, onPick }) {
  const words = find.trim().toLowerCase(),
    found = items.filter((i) => `${title(i)} ${companyName(i.bill.provider)}`.toLowerCase().includes(words));
  const groups = [
    ['Needs review', 'look', 'review'],
    ['Ready', 'good', 'ready']
  ]
    .map(([name, dot, kind]) => ({ name, dot, items: found.filter((i) => status(i) === kind) }))
    .filter((g) => g.items.length);
  return html`<nav class="side" aria-label="Bills">
    <div id="ls" class=${open || words ? 'ls on' : 'ls'}>
      ${groups.map(
        (g) =>
          html`<div key=${g.name}>
            <h2
              class="gh"
              ...${mini ? tip(g.name) : {}}
              style="display: flex; align-items: center; gap: 9px; font-size: 15px; letter-spacing: -.01em"
            >
              <${Dot} kind=${g.dot} /><span class="fx" style="flex: 1">${g.name}</span
              ><span class="g fx" style="font-weight: 400">${g.items.length}</span>
            </h2>
            ${g.items.map((i) => {
              const { payable, dueDate, provider } = i.bill,
                amount =
                  payable === null
                    ? 'amount not readable'
                    : payable < 0
                      ? `${pkr(-payable)} in credit, nothing to pay`
                      : pkr(payable),
                full = `${title(i)}, ${amount}${dueDate ? `, due ${dateName(dueDate)}` : ''}`;
              return html`<button
                type="button"
                class="it"
                key=${i.id}
                ...${mini ? tip(full) : {}}
                aria-label=${mini ? full : undefined}
                aria-current=${i.id === current}
                onClick=${() => onPick(i.id)}
                style="gap: 14px"
              >
                <${ListLogo} provider=${provider} /><span class="fx" style="flex: 1; min-width: 0; line-height: 1.4"
                  ><span
                    style="display: block; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis"
                    >${shortName(provider)}${i.bill.month ? ` ${monthName(i.bill.month).split(' ')[0]}` : ''}</span
                  ><span class="g" style="display: block; font-size: 13px; font-weight: 400"
                    >${dueDate ? `Due ${dateShort(dueDate).replace(/ \d{4}$/, '')}` : 'No due date'}</span
                  ></span
                ><span class="fx" style="color: var(--ink); font-weight: 400; font-variant-numeric: tabular-nums"
                  >${payable === null ? '' : num(payable).replace('-', '−')}</span
                >
              </button>`;
            })}
          </div>`
      )}
      ${!found.length && html`<p class="g" style="padding: 18px 20px">No bills match. Try a provider or a month.</p>`}
    </div>
  </nav>`;
}

const ListLogo = ({ provider }) =>
  provider ? html`<img src=${`/logos/${provider}.png`} alt="" class="ll" />` : html`<${Logo} size="30" />`;
