"use client";

type ImageProps = {
  alt?: string;
  className?: string;
  base64?: string;
  mediaType?: string;
  uint8Array?: Uint8Array;
};

export function Image({ alt, className, base64, mediaType }: ImageProps) {
  if (!base64) return null;
  const src = `data:${mediaType ?? "image/png"};base64,${base64}`;
  return <img alt={alt ?? ""} className={className} src={src} />;
}
