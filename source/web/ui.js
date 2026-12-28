// Preact set up with htm, plus the few icons and small pieces every screen shares.
import { h, render, Fragment } from '/vendor/preact.js';
import htm from '/vendor/htm.js';

export const html = htm.bind(h);
export { render, Fragment };

const PATHS = {
  key: 'm7.4 8.6 5.8-5.8M11 5l1.8 1.8M8.2 10.800a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  side: 'M3.500 2.500h9a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 2 12V4a1.500 1.500 0 0 1 1.500-1.500zM6.300 2.500v11',
  close: 'm4 4 8 8M12 4l-8 8', down: 'm4 6 4 4 4-4', search: 'm10.5 10.5 3 3M11.600 7a4.600 4.600 0 1 1-9.200 0 4.600 4.600 0 0 1 9.200 0z',
  edit: 'M10.500 3 13 5.500 5.500 13H3v-2.500z', check: 'm3 8.500 3.200 3.200L13 4.800', tick: 'm4 8.400 2.700 2.700L12 5.500'
};
export const Icon = ({ name, size = 16, color = 'currentColor', width = 1.4, style }) => html`<svg aria-hidden="true" width=${size} height=${size} viewBox="0 0 16 16" fill="none" stroke=${color} stroke-width=${width} stroke-linecap="round" stroke-linejoin="round" style=${style}><path d=${PATHS[name]} /></svg>`;

const DOTS = { good: ['#12a36d', 'm5 8.2 2 2 4-4.2'], look: ['#c2560c', 'M8 4.8v3.6M8 11v.1'], none: ['#8b8d95', 'M5.2 8h5.6'], bad: ['#c2560c', 'm5.700 5.700 4.600 4.600M10.300 5.700l-4.600 4.600'] };
/** A filled circle with a mark: good, look (needs a look), bad (missing) or none (can't tell). */
export const Dot = ({ kind, size = 18 }) => html`<svg aria-hidden="true" width=${size} height=${size} viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="7" fill=${DOTS[kind][0]} stroke="none" /><path d=${DOTS[kind][1]} /></svg>`;

const COMPANIES = { KE: 'K-Electric', LESCO: 'Lahore Electric Supply Company', IESCO: 'Islamabad Electric Supply Company' };
export const companyName = (provider) => COMPANIES[provider] ?? 'Electricity company';
export const shortName = (provider) => provider ?? 'Unknown';
export const Logo = ({ provider, size, radius = 10 }) => (COMPANIES[provider]
  ? html`<img class="logo" src=${`/logos/${provider}.png`} alt="" style=${`width: ${size}px; height: ${size}px; border-radius: ${radius}px`} />`
  : html`<span aria-hidden="true" class="logo" style=${`width: ${size}px; height: ${size}px; border-radius: ${radius}px; background: #f1f1f3`}></span>`);
