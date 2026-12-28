// Gets a photo ready for the AI: right way up, a size it reads well, and in a format all three accept.
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { AppError } from './errors.js';

const LONG_EDGE = 2500,
  SMALL = 1800;

export async function prepareImage(buffer) {
  let upright, size;
  try {
    // Only photos. The image library also opens SVG and other formats, which can hold more than a picture.
    if (!['jpeg', 'png', 'webp'].includes((await sharp(buffer).metadata()).format)) throw new Error('Not a photo');
    upright = await sharp(buffer, { limitInputPixels: 80_000_000 })
      .rotate()
      .flatten({ background: '#fff' })
      .png({ compressionLevel: 1 })
      .toBuffer();
    size = await sharp(upright).metadata();
  } catch {
    throw new AppError('bad_file', 'This file isn’t a photo we can open. Use a JPG, PNG or WebP.');
  }
  if (Math.max(size.width, size.height) < 500)
    throw new AppError('blurry', 'This photo is too small to read. Take a new one, closer to the bill.');
  const longest = Math.max(size.width, size.height),
    target = longest > LONG_EDGE ? LONG_EDGE : Math.max(longest, SMALL);
  const encode = async (image) => ({
    type: 'image/jpeg',
    data: (await image.jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer()).toString('base64')
  });
  const fit = (image) => image.resize({ width: target, height: target, fit: 'inside', kernel: 'lanczos3' });
  return {
    id: createHash('sha256').update(buffer).digest('hex').slice(0, 16),
    width: size.width,
    height: size.height,
    upright,
    full: await encode(fit(sharp(upright))),
    /** The page in three overlapping strips, each enlarged, for a closer second look. */
    strips: () =>
      Promise.all(
        [0, 0.3, 0.6].map((top) =>
          encode(
            fit(
              sharp(upright).extract({
                left: 0,
                top: Math.floor(size.height * top),
                width: size.width,
                height: Math.floor(size.height * 0.4)
              })
            )
          )
        )
      )
  };
}
