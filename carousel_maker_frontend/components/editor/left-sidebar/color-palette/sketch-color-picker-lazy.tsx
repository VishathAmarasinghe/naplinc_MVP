'use client';

import dynamic from 'next/dynamic';
import type { ColorResult } from 'react-color';

const SketchPicker = dynamic(
  () => import('react-color').then((mod) => mod.SketchPicker),
  { ssr: false, loading: () => <div className="h-[220px] animate-pulse rounded-lg bg-muted" /> }
);

interface SketchColorPickerLazyProps {
  color: string;
  onChange: (hex: string) => void;
}

export function SketchColorPickerLazy({ color, onChange }: SketchColorPickerLazyProps) {
  return (
    <SketchPicker
      color={color}
      onChange={(result: ColorResult) => {
        onChange(result.hex);
      }}
      disableAlpha
      width="100%"
    />
  );
}
