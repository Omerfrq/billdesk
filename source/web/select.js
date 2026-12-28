// A dropdown in Billdesk's own style. Works like a native one: arrows, Home, End, typing a name, Enter, Escape and Tab.
import { useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, Icon } from './ui.js';

/** `groups` is [{ name, options: [{ id, name, about }] }]. `labelledby` is the id of its label. */
export function Select({ id, value, groups, labelledby, onChange }) {
  const [open, setOpen] = useState(false),
    [at, setAt] = useState(0),
    [space, setSpace] = useState({ height: 300, up: false });
  const root = useRef(),
    typed = useRef({ text: '', time: 0 }),
    all = groups.flatMap((g) => g.options),
    now = all.find((o) => o.id === value) ?? all[0];
  const show = (index = all.indexOf(now)) => {
    const box = root.current.getBoundingClientRect(),
      below = innerHeight - box.bottom - 16,
      above = box.top - 16,
      up = below < 200 && above > below;
    setSpace({ up, height: Math.min(300, up ? above : below) });
    setAt(index);
    setOpen(true);
  };
  const pick = (option) => {
    onChange(option.id);
    setOpen(false);
    root.current.querySelector('button').focus();
  };
  useEffect(() => {
    if (open) root.current.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }, [open, at]);
  useEffect(() => {
    if (!open) return;
    const away = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);

  const keys = (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const last = all.length - 1,
      letter = e.key.length === 1 && e.key !== ' ';
    if (letter) {
      const fresh = e.timeStamp - typed.current.time > 700;
      typed.current = { text: (fresh ? '' : typed.current.text) + e.key.toLowerCase(), time: e.timeStamp };
      const found = all.findIndex((o) =>
        o.name
          .toLowerCase()
          .split(' ')
          .some((_, i, words) => words.slice(i).join(' ').startsWith(typed.current.text))
      );
      if (found >= 0) open ? setAt(found) : show(found);
    } else if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    } else if (e.key === 'Escape') (e.stopPropagation(), setOpen(false));
    else if (e.key === 'Tab') return setOpen(false);
    else if (e.key === 'Enter' || e.key === ' ') pick(all[at]);
    else {
      const to = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[e.key];
      if (to === undefined) return;
      setAt(to);
    }
    e.preventDefault();
  };
  return html`<div ref=${root} class="sl">
    <button
      type="button"
      id=${id}
      role="combobox"
      class="in"
      aria-haspopup="listbox"
      aria-expanded=${open}
      aria-controls=${`${id}-list`}
      aria-labelledby=${`${labelledby} ${id}`}
      aria-activedescendant=${open ? `${id}-${at}` : undefined}
      onClick=${() => (open ? setOpen(false) : show())}
      onKeyDown=${keys}
    >
      <span>${now.name}</span><${Icon} name="down" color="var(--faint)" />
    </button>
    ${
      open &&
      html`<div
        id=${`${id}-list`}
        role="listbox"
        aria-labelledby=${labelledby}
        class=${space.up ? 'sm up' : 'sm'}
        style=${`max-height: ${space.height}px`}
      >
        ${groups.map(
          (g) =>
            html`<div key=${g.name} role="group" aria-label=${g.name}>
              ${groups.length > 1 && html`<div class="sh" aria-hidden="true">${g.name}</div>`}
              ${g.options.map((o) => {
                const i = all.indexOf(o);
                return html`<div
                  key=${o.id}
                  id=${`${id}-${i}`}
                  role="option"
                  aria-selected=${o === now}
                  class=${i === at ? 'so on' : 'so'}
                  onPointerMove=${() => at !== i && setAt(i)}
                  onPointerDown=${(e) => e.preventDefault()}
                  onClick=${() => pick(o)}
                >
                  <span style="flex: 1; min-width: 0"
                    >${o.name}${o.about && html`<span class="g" style="display: block; font-size: 13px; line-height: 1.35">${o.about}</span>`}</span
                  >${o === now && html`<${Icon} name="check" width="1.6" />`}
                </div>`;
              })}
            </div>`
        )}
      </div>`
    }
  </div>`;
}
