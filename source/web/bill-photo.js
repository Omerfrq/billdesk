// The original photo: the panel that shows it, and strips cut from it.
import { useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, tip, Icon, Twice } from './ui.js';
import { enlarge } from './enlarge.js';
import { boxesFor } from '../core/places.js';
import { title } from './view.js';

/** A strip cut from the photo, so a reading can be compared at a glance. Clicking it opens the bill at that spot. */
export function Cut({ item, box, label, side = 0.03, edge = 0.008, onOpen }) {
  const area = box && [
      Math.max(0, box[0] - side),
      Math.max(0, box[1] - edge),
      Math.min(1, box[2] + side),
      Math.min(1, box[3] + edge)
    ],
    canvas = useRef();
  useEffect(() => {
    if (!area) return;
    const photo = new Image();
    let gone = false;
    photo.onload = () => {
      if (!gone && canvas.current) {
        enlarge(canvas.current, photo, area, canvas.current.offsetWidth * Math.max(2, devicePixelRatio));
        canvas.current.classList.remove('sk');
      }
    };
    photo.src = item.src;
    return () => {
      gone = true;
    };
  }, [item.src, area?.join()]);
  if (!area) return html`<p class="g" style="margin-top: 12px">Open the original bill to compare it.</p>`;
  const w = (area[2] - area[0]) * item.width,
    h = (area[3] - area[1]) * item.height;
  return html`<button
    type="button"
    class="cut"
    aria-label=${`See ${label} on the original bill`}
    ...${tip('See it on the bill')}
    onClick=${() => onOpen(box)}
    style=${`max-width: ${Math.round(w * 2.5)}px`}
  >
    <canvas ref=${canvas} class="sk" style=${`aspect-ratio: ${w / h}`}></canvas>
  </button>`;
}

/** Boxes to draw on the photo for whatever is being looked at. */
export function spotsFor({ places }, tab, hover) {
  if (!places) return [];
  if (hover) return boxesFor(places, hover);
  return {
    charges: ['elec', 'fixed', 'fuel', 'other', 'tax', 'due'],
    usage: ['units'],
    meter: ['units'],
    payments: ['payable', 'late'],
    checks: ['bill']
  }[tab].flatMap((k) => places[k] ?? []);
}

export function Photo({ item, spots, at, onClose, onRemove }) {
  const [zoom, setZoom] = useState(false),
    [ready, setReady] = useState(false),
    close = useRef(),
    page = useRef(),
    settled = useRef(false),
    pc = (v) => `${(v * 100).toFixed(2)}%`;
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, []);
  // Opened from a strip: zoom in and bring that spot to the middle. Again once the panel has finished sliding, as its size changes.
  useEffect(() => {
    if (at) setZoom(true);
  }, [at]);
  useEffect(() => {
    if (!at || !zoom || !ready) return;
    const go = (behavior) => {
      const photo = page.current,
        view = photo.parentElement,
        [l, t, r, b] = at.box;
      view.scrollTo({
        behavior,
        left: photo.offsetLeft + ((l + r) / 2) * photo.offsetWidth - view.clientWidth / 2,
        top: photo.offsetTop + ((t + b) / 2) * photo.offsetHeight - view.clientHeight / 2
      });
    };
    // Already zoomed in: glide there.
    if (settled.current) return go(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
    go('instant');
    const wait = setTimeout(() => {
      go('instant');
      settled.current = true;
    }, 260);
    return () => clearTimeout(wait);
  }, [at, zoom, ready]);
  useEffect(() => {
    if (!zoom) settled.current = false;
  }, [zoom]);
  // A wide area gets less zoom, so all of it fits.
  const size = !zoom ? 100 : at ? Math.min(180, Math.max(110, 90 / (at.box[2] - at.box[0]))) : 180;
  return html`<aside class="bp" aria-label="Original bill" onKeyDown=${(e) => e.key === 'Escape' && onClose()}>
    <div class="bh">
      <h2 style="flex: 1; font-size: 18px">Original bill</h2>
      <button type="button" class="ed" onClick=${() => setZoom(!zoom)}>${zoom ? 'Fit' : 'Zoom in'}</button
      ><button
        type="button"
        ref=${close}
        class="ed"
        aria-label="Close bill"
        onClick=${onClose}
        style="min-width: 44px; justify-content: center"
      >
        <${Icon} name="close" width="1.5" />
      </button>
    </div>
    <div class="bs">
      <div ref=${page} class=${ready ? '' : 'ph sk'} style=${`position: relative; width: ${size}%`}>
        <img
          src=${item.src}
          onLoad=${() => setReady(true)}
          alt=${`${title(item)} bill`}
          style=${`display: block; width: 100%; height: auto; aspect-ratio: ${item.width} / ${item.height}; border-radius: 6px; opacity: ${ready ? 1 : 0}`}
        />${ready && spots.map(([l, t, r, b]) => html`<div aria-hidden="true" class="sp" style=${`left: ${pc(l)}; top: ${pc(t + 0.003)}; width: ${pc(r - l)}; height: ${pc(b - t - 0.006)}`}></div>`)}
      </div>
      <${Twice}
        ask="Remove this bill"
        sure="Click again to remove"
        onYes=${onRemove}
        style="margin-top: 14px; min-height: 44px"
      />
    </div>
  </aside>`;
}
