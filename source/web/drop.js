// The dashed area for choosing or dropping files. A dropped folder is opened and its files are used.
import { useState } from '/vendor/hooks.js';
import { html } from './ui.js';

const asFile = (entry) => new Promise((done, fail) => entry.file(done, fail));

/** Every file in a dropped folder, including the folders inside it. */
async function filesUnder(entry) {
  if (entry.isFile) return [await asFile(entry)];
  const reader = entry.createReader(),
    inside = [];
  // The browser hands over a folder in parts. An empty part means that was all of it.
  for (let part; (part = await new Promise((done, fail) => reader.readEntries(done, fail))).length;)
    inside.push(...part);
  const seen = inside.filter((e) => !e.name.startsWith('.')); // not .DS_Store and the like
  return (await Promise.all(seen.map(filesUnder))).flat();
}

export async function filesDropped({ items, files }) {
  // The list empties once the drop event is over, so take the entries before waiting for anything.
  const entries = [...(items ?? [])].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((entry) => entry.isDirectory)) return [...files];
  return (await Promise.all(entries.map(filesUnder))).flat();
}

export function DropZone({ top, folder = false, accept, onFiles, children }) {
  const [over, setOver] = useState(false);
  const drop = async (e) => {
    e.preventDefault();
    setOver(false);
    const files = await filesDropped(e.dataTransfer).catch(() => []);
    if (files.length) onFiles(files);
  };
  return html`<label
    class=${over ? 'dz over' : 'dz'}
    onDragOver=${(e) => {
      e.preventDefault();
      setOver(true);
    }}
    onDragLeave=${() => setOver(false)}
    onDrop=${drop}
    style=${`margin-top: ${top}px`}
    ><input
      type="file"
      multiple
      webkitdirectory=${folder}
      accept=${accept}
      class="fi"
      onChange=${(e) => {
        const files = [...e.target.files];
        e.target.value = '';
        onFiles(files);
      }}
    />${children}</label
  >`;
}
