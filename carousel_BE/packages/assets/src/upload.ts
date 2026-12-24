import sharp from 'sharp';
import { PREVIEW_MAX_PX, UPLOAD_MAX_BYTES } from '@vb/schema';

export type UploadErrorCode = 'unsupported' | 'too_large' | 'corrupt';

export const UPLOAD_MESSAGES: Record<UploadErrorCode, string> = {
  unsupported: 'Unsupported image type: use PNG, JPEG or WebP',
  too_large: 'Image is larger than 15 MB',
  corrupt: 'The image could not be read',
};

export class UploadError extends Error {
  constructor(readonly code: UploadErrorCode) {
    super(UPLOAD_MESSAGES[code]);
  }
}

export type ProcessedUpload = { original: Buffer; preview: Buffer; ext: 'jpg' | 'png' | 'webp'; mime: string; width: number; height: number; brightness: number };

const FORMATS = { jpeg: { ext: 'jpg', mime: 'image/jpeg' }, png: { ext: 'png', mime: 'image/png' }, webp: { ext: 'webp', mime: 'image/webp' } } as const;

/** HEIC/HEIF/AVIF files start with an ISO-BMFF `ftyp` box; turned away by signature whatever the decoder supports. */
function isIsoBmff(buf: Buffer): boolean {
  return buf.length >= 12 && buf.toString('latin1', 4, 8) === 'ftyp';
}

/** `maxSide`: also the kept picture is made this small. `maxPixels`: a small file can unpack to a picture that fills the memory. */
export type UploadLimits = { maxSide?: number; maxPixels?: number };

/**
 * Checks and normalises an uploaded image: size first, then format (JPEG, PNG or WebP), then a full decode.
 * The original is re-encoded upright with no metadata (EXIF and GPS removed); the preview fits in 2160×2160.
 */
export async function processUpload(buf: Buffer, { maxSide, maxPixels }: UploadLimits = {}): Promise<ProcessedUpload> {
  if (buf.length > UPLOAD_MAX_BYTES) throw new UploadError('too_large');
  if (isIsoBmff(buf)) throw new UploadError('unsupported');
  let format: string | undefined;
  let pixels = 0;
  try {
    const head = await sharp(buf).metadata();
    format = head.format;
    pixels = head.width * head.height;
  } catch {
    throw new UploadError('corrupt');
  }
  if (!format) throw new UploadError('corrupt');
  if (!(format in FORMATS)) throw new UploadError('unsupported');
  if (maxPixels && pixels > maxPixels) throw new UploadError('too_large');
  const f = FORMATS[format as keyof typeof FORMATS];
  try {
    // failOn 'warning' turns truncated or damaged files into errors instead of grey patches.
    const input = () => sharp(buf, { failOn: 'warning' }).rotate();
    const { data: original, info } = await (maxSide ? input().resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true }) : input()).toFormat(format as keyof typeof FORMATS).toBuffer({ resolveWithObject: true });
    const preview = await input()
      .resize(PREVIEW_MAX_PX, PREVIEW_MAX_PX, { fit: 'inside', withoutEnlargement: true })
      .toFormat(format as keyof typeof FORMATS)
      .toBuffer();
    const stats = await sharp(preview).greyscale().stats();
    const brightness = Math.round((stats.channels[0]!.mean / 255) * 1000) / 1000;
    return { original, preview, ext: f.ext, mime: f.mime, width: info.width, height: info.height, brightness };
  } catch {
    throw new UploadError('corrupt');
  }
}
