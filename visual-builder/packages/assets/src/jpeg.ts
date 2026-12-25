import sharp from 'sharp';

/** A picture as JPEG, on white where it was see-through. */
export const toJpeg = (data: Buffer, quality: number, width?: number): Promise<Buffer> =>
  sharp(data).resize(width ? { width, withoutEnlargement: true } : undefined).flatten({ background: '#FFFFFF' }).jpeg({ quality, mozjpeg: true }).toBuffer();
