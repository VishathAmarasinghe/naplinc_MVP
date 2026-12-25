import sharp from 'sharp';

/** A picture as JPEG, on white where it was see-through. */
export const toJpeg = (data: Buffer, quality: number, width?: number): Promise<Buffer> => sharp(data).resize(width ? { width } : undefined).flatten({ background: '#FFFFFF' }).jpeg({ quality, mozjpeg: true }).toBuffer();

/** The pixels of a picture as RGBA, read outside of this thread: a whole slide takes a fifth of the time it takes in plain JavaScript. */
export async function pixelsOf(picture: Buffer): Promise<{ data: Uint8Array; width: number; height: number }> {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
/** Never larger than it is. */
export const toPng = (data: Buffer, width: number): Promise<Buffer> => sharp(data).resize({ width, withoutEnlargement: true }).png().toBuffer();
