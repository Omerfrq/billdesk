// Preact set up with htm, plus the few icons and small pieces every screen shares.
import { h, render, Fragment } from '/vendor/preact.js';
import htm from '/vendor/htm.js';
import { useEffect, useLayoutEffect, useRef, useState } from '/vendor/hooks.js';

export const html = htm.bind(h);
export { render, Fragment };

const PATHS = {
  key: 'm7.4 8.6 5.8-5.8M11 5l1.8 1.8M8.2 10.800a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  side: 'M3.500 2.500h9a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 2 12V4a1.500 1.500 0 0 1 1.500-1.500zM6.300 2.500v11',
  close: 'm4 4 8 8M12 4l-8 8',
  down: 'm4 6 4 4 4-4',
  search: 'm10.5 10.5 3 3M11.600 7a4.600 4.600 0 1 1-9.200 0 4.600 4.600 0 0 1 9.200 0z',
  sun: 'M8 5.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600zM8 1.800v.9M8 13.300v.9M1.800 8h.9M13.300 8h.9M3.600 3.600l.65.65M11.750 11.750l.65.65M3.600 12.400l.65-.65M11.750 4.250l.65-.65',
  moon: 'M13.400 9.600A5.700 5.700 0 0 1 6.400 2.600a5.700 5.700 0 1 0 7 7z',
  edit: 'M10.500 3 13 5.500 5.500 13H3v-2.500z',
  check: 'm3 8.500 3.200 3.200L13 4.800',
  tick: 'm4 8.400 2.700 2.700L12 5.500'
};
export const Icon = ({ name, size = 16, color = 'currentColor', width = 1.4, style }) =>
  html`<svg
    aria-hidden="true"
    width=${size}
    height=${size}
    viewBox="0 0 16 16"
    fill="none"
    stroke=${color}
    stroke-width=${width}
    stroke-linecap="round"
    stroke-linejoin="round"
    style=${style}
  >
    <path d=${PATHS[name]} />
  </svg>`;

const DOTS = {
  good: ['var(--good)', 'm5 8.2 2 2 4-4.2'],
  look: ['var(--alert)', 'M8 4.8v3.6M8 11v.1'],
  none: ['var(--faint)', 'M5.2 8h5.6'],
  bad: ['var(--alert)', 'm5.700 5.700 4.600 4.600M10.300 5.700l-4.600 4.600']
};
/** A filled circle with a mark: good, look (needs a look), bad (missing) or none (can't tell). */
export const Dot = ({ kind, size = 18 }) =>
  html`<svg
    aria-hidden="true"
    width=${size}
    height=${size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="#fff"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <circle cx="8" cy="8" r="7" fill=${DOTS[kind][0]} stroke="none" />
    <path d=${DOTS[kind][1]} />
  </svg>`;

const COMPANIES = {
  KE: 'K-Electric',
  LESCO: 'Lahore Electric Supply Company',
  IESCO: 'Islamabad Electric Supply Company'
};
export const companyName = (provider) => COMPANIES[provider] ?? 'Electricity company';
export const shortName = (provider) => provider ?? 'Unknown';
export const Logo = ({ provider, size, radius = 10 }) =>
  COMPANIES[provider]
    ? html`<img
        class="logo"
        src=${`/logos/${provider}.png`}
        alt=""
        style=${`width: ${size}px; height: ${size}px; border-radius: ${radius}px`}
      />`
    : html`<span
        aria-hidden="true"
        class="logo"
        style=${`width: ${size}px; height: ${size}px; border-radius: ${radius}px; background: var(--on)`}
      ></span>`;

/** A small link for something that can't be undone. The first click asks, the second does it. */
export function Twice({ ask, sure, onYes, style = '' }) {
  const [asked, setAsked] = useState(false);
  return html`<button
    type="button"
    class="vb"
    style=${`margin: 0; min-height: 0; font-size: inherit; ${asked ? 'color: var(--warn); ' : ''}${style}`}
    onClick=${() => (asked ? onYes() : setAsked(true))}
    onBlur=${() => setAsked(false)}
  >
    ${asked ? sure : ask}
  </button>`;
}

/** What an element says on hover: a plain label, or a title with rows of [colour, name, value]. */
export const tip = (name, rows) => ({ 'data-tip': name, ...(rows && { 'data-rows': JSON.stringify(rows) }) });
export const TipCard = ({ name, rows }) =>
  html`<span class="tn">${name}</span
    >${rows.map(([color, label, value]) => html`<span class="tr">${color && html`<i style=${`background: ${color}`}></i>`}<span class="g" style="flex: 1">${label}</span><b>${value}</b></span>`)}`;

/** Draws the one tooltip on the page, for whatever element with a tip is pointed at or focused. */
export function Tips() {
  const [now, setNow] = useState(null),
    box = useRef();
  useEffect(() => {
    const show = (e) => {
        const on = e.target.closest?.('[data-tip]');
        if (!on || (e.type === 'focusin' && !on.matches(':focus-visible'))) return setNow(null);
        setNow((old) =>
          old?.on === on
            ? old
            : { on, name: on.dataset.tip, rows: on.dataset.rows ? JSON.parse(on.dataset.rows) : null }
        );
      },
      hide = () => setNow(null),
      leave = (e) => e.pointerType !== 'touch' && hide(),
      press = (e) => !e.target.closest?.('[data-rows]') && hide(),
      key = (e) => e.key === 'Escape' && hide();
    const events = [
      ['pointerover', show],
      ['focusin', show],
      ['focusout', (e) => setNow((old) => (old?.on === e.target ? null : old))],
      ['click', press],
      ['scroll', hide],
      ['keydown', key]
    ];
    document.documentElement.addEventListener('pointerleave', leave);
    events.forEach(([name, run]) => addEventListener(name, run, true));
    return () => {
      events.forEach(([name, run]) => removeEventListener(name, run, true));
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);
  // Rows sit beside what they describe, so a chart stays visible. Labels sit below, or above when there is no room.
  useLayoutEffect(() => {
    if (!now) return;
    const at = (now.on.querySelector('[data-at]') ?? now.on).getBoundingClientRect(),
      me = box.current,
      w = me.offsetWidth,
      h = me.offsetHeight;
    let x = at.left + at.width / 2 - w / 2,
      y = at.bottom + 8;
    if (now.rows) {
      x = at.right + 10 + w > innerWidth - 8 ? at.left - w - 10 : at.right + 10;
      y = at.top;
    }
    if (y + h > innerHeight - 8) y = now.rows ? innerHeight - h - 8 : at.top - h - 8;
    me.style.left = `${Math.round(Math.max(8, Math.min(x, innerWidth - w - 8)))}px`;
    me.style.top = `${Math.round(Math.max(8, y))}px`;
  }, [now]);
  return (
    now &&
    html`<div ref=${box} aria-hidden="true" class=${now.rows ? 'tt tc' : 'tt tl1'}>
      ${now.rows ? html`<${TipCard} name=${now.name} rows=${now.rows} />` : now.name}
    </div>`
  );
}

/** Light or dark. Follows the computer until someone picks one. theme.js sets it before the page is drawn. */
export function ThemeButton() {
  const root = document.documentElement,
    [dark, setDark] = useState(root.dataset.theme === 'dark'),
    label = dark ? 'Use light mode' : 'Use dark mode';
  useEffect(() => {
    const follow = () => setDark(root.dataset.theme === 'dark');
    addEventListener('themechange', follow);
    return () => removeEventListener('themechange', follow);
  }, []);
  return html`<button
    type="button"
    class="sb th"
    aria-label=${label}
    ...${tip(label)}
    onClick=${() => window.setTheme(dark ? 'light' : 'dark')}
  >
    <${Icon} name=${dark ? 'sun' : 'moon'} size="18" />
  </button>`;
}
