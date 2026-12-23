import Image from 'next/image';

export function NaplincLogo({ size = 40 }: { size?: number }) {
  return (
    <Image
      src="/og-image.png"
      alt=""
      width={size}
      height={size}
      className="block shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  );
}
