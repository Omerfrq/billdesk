// Draws part of a photo larger and sharper, so small print is easy to read.
// Plain sharpening only. An AI upscaler can invent digits, and this picture is the proof.
const MOST = 1800,
  STRENGTH = 0.9;

/** Average of the `r` values on each side, along rows (step 1) or columns (step = width). */
function blur(from, to, lines, length, next, step, r) {
  for (let line = 0; line < lines; line++) {
    const start = line * next,
      at = (i) => from[start + Math.max(0, Math.min(length - 1, i)) * step];
    let total = 0;
    for (let i = -r; i <= r; i++) total += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * step] = total / (2 * r + 1);
      total += at(i + r + 1) - at(i - r);
    }
  }
}

/** `box` is [left, top, right, bottom] as parts of the photo. `width` is the size on screen in real pixels. */
export function enlarge(canvas, photo, [l, t, r, b], width) {
  const W = photo.naturalWidth,
    H = photo.naturalHeight,
    w = (r - l) * W,
    h = (b - t) * H,
    scale = Math.max(1, Math.min(width, MOST) / w);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(photo, l * W, t * H, w, h, 0, 0, canvas.width, canvas.height);
  const { width: cw, height: ch } = canvas,
    image = pen.getImageData(0, 0, cw, ch),
    data = image.data,
    light = new Float32Array(cw * ch),
    half = new Float32Array(cw * ch),
    soft = new Float32Array(cw * ch),
    radius = Math.max(1, Math.round(scale));
  for (let i = 0; i < light.length; i++) light[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  blur(light, half, ch, cw, cw, 1, radius);
  blur(half, soft, cw, ch, 1, cw, radius);
  // Push each dot away from the average around it. Only lightness changes, so colours stay true.
  for (let i = 0; i < light.length; i++) {
    const more = (light[i] - soft[i]) * STRENGTH;
    for (let c = 0; c < 3; c++) data[i * 4 + c] += more;
  }
  pen.putImageData(image, 0, 0);
}
