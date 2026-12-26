/** LinkedIn does not take WebP. The browser draws the picture and saves it as PNG. */
export async function imageToPng(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The picture could not be converted.');
    return new File([blob], file.name.replace(/\.webp$/i, '') + '.png', { type: 'image/png' });
  } finally {
    bitmap.close();
  }
}
