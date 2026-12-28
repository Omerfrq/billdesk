// Reads the words and their positions on this computer (Tesseract, no internet). Only used to
// draw the highlight boxes on the photo. The bill's values never come from here.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';

const require = createRequire(import.meta.url);
const langPath = join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
let worker,
  queue = Promise.resolve();

/** Table lines stop the word finder on clean scans, so paint them white. Photos are left alone: shadows look like lines there. */
function withoutLines(pixels, { width, height }) {
  const bright = pixels.reduce((n, v) => n + (v > 235), 0) / pixels.length;
  if (bright < 0.5) return pixels;
  const out = Buffer.from(pixels);
  const wipe = (lines, length, at, longest) => {
    for (let line = 0; line < lines; line++)
      for (let i = 0, start = 0; i <= length; i++) {
        if (i < length && pixels[at(line, i)] < 170) continue;
        if (i - start >= longest) for (let k = start; k < i; k++) out[at(line, k)] = 255;
        start = i + 1;
      }
  };
  wipe(height, width, (y, x) => y * width + x, Math.round(width * 0.035));
  wipe(width, height, (x, y) => y * width + x, Math.round(width * 0.022));
  return out;
}

async function read({ upright, width, height }) {
  worker ??= createWorker('eng', 1, { langPath, cacheMethod: 'none' }).then(async (w) => {
    await w.setParameters({ tessedit_pageseg_mode: '11' });
    return w;
  });
  const scale = Math.max(1, Math.min(3, 2000 / width)),
    { data: pixels, info } = await sharp(upright)
      .resize({ width: Math.round(width * scale) })
      .grayscale()
      .normalize()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const page = await sharp(withoutLines(pixels, info), { raw: { width: info.width, height: info.height, channels: 1 } })
    .png()
    .toBuffer();
  const { data } = await (await worker).recognize(page, {}, { blocks: true, text: false });
  const words = data.blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  const place = (v, side) => Math.round((v / scale / side) * 10000) / 10000;
  return words
    .filter((w) => w.confidence > 20 && w.text.trim())
    .map((w) => ({
      text: w.text,
      box: [place(w.bbox.x0, width), place(w.bbox.y0, height), place(w.bbox.x1, width), place(w.bbox.y1, height)]
    }));
}
/** Words with [left, top, right, bottom] as parts of the page from 0 to 1. One photo at a time. */
export const findWords = (image) => (queue = queue.catch(() => {}).then(() => read(image)));
export const stopFinding = async () => {
  if (worker) {
    await (await worker).terminate();
    worker = undefined;
  }
};
