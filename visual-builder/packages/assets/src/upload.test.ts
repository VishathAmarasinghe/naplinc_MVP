import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { UPLOAD_MAX_BYTES } from '@vb/schema';
import { ASSET_PROVIDERS } from './providers.ts';
import { processUpload, UploadError } from './upload.ts';

const solid = (w: number, h: number, background: string) => sharp({ create: { width: w, height: h, channels: 3, background } });

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof UploadError ? e.code : `other: ${String(e)}`;
  }
}

describe('processUpload', () => {
  test('JPEG with EXIF orientation 6 (400x200) comes out 200x400', async () => {
    const input = await solid(400, 200, '#808080').jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const r = await processUpload(input);
    expect([r.width, r.height]).toEqual([200, 400]);
    expect(r.ext).toBe('jpg');
    expect(r.mime).toBe('image/jpeg');
    const out = await sharp(r.original).metadata();
    expect([out.width, out.height]).toEqual([200, 400]);
  });

  test('original has no EXIF after processing', async () => {
    const input = await solid(300, 200, '#808080').jpeg().withExifMerge({ IFD0: { Copyright: 'someone' } }).toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const r = await processUpload(input);
    expect((await sharp(r.original).metadata()).exif).toBeUndefined();
  });

  test('preview of a 5000x3000 PNG is 2160x1296', async () => {
    const r = await processUpload(await solid(5000, 3000, '#336699').png().toBuffer());
    const p = await sharp(r.preview).metadata();
    expect([p.width, p.height]).toEqual([2160, 1296]);
    expect([r.width, r.height]).toEqual([5000, 3000]);
    expect(r.ext).toBe('png');
  });

  test('a small image is not enlarged', async () => {
    const r = await processUpload(await solid(800, 600, '#336699').webp().toBuffer());
    expect((await sharp(r.preview).metadata()).width).toBe(800);
    expect(r.ext).toBe('webp');
  });

  test('brightness of a white image is 1 and black 0', async () => {
    expect((await processUpload(await solid(64, 64, '#FFFFFF').png().toBuffer())).brightness).toBe(1);
    expect((await processUpload(await solid(64, 64, '#000000').png().toBuffer())).brightness).toBe(0);
  });

  test('GIF is unsupported; random bytes are corrupt; 16 MB is too_large', async () => {
    expect(await codeOf(processUpload(await solid(10, 10, '#FF0000').gif().toBuffer()))).toBe('unsupported');
    expect(await codeOf(processUpload(Buffer.from('not an image at all, just some bytes'.repeat(20))))).toBe('corrupt');
    expect(await codeOf(processUpload(Buffer.alloc(UPLOAD_MAX_BYTES + 1024 * 1024)))).toBe('too_large');
  });

  test('HEIC is unsupported, by its file signature', async () => {
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(200)]);
    expect(await codeOf(processUpload(heic))).toBe('unsupported');
  });

  test('a truncated JPEG is corrupt', async () => {
    const full = await solid(400, 300, '#808080').jpeg().toBuffer();
    expect(await codeOf(processUpload(full.subarray(0, Math.floor(full.length / 2))))).toBe('corrupt');
  });
});

test('asset providers: uploads and generated pictures', () => {
  expect(Object.keys(ASSET_PROVIDERS)).toEqual(['upload', 'generated']);
  expect(ASSET_PROVIDERS.upload!.rights).toMatch(/user/i);
});
