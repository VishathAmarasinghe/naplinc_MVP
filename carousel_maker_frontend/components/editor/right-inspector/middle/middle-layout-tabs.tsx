'use client';

import { ImageIcon, LayoutTemplate, Type } from 'lucide-react';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import type { MiddleLayoutVariant } from '@/lib/editor/middle-slide';

const VARIANT_OPTIONS = [
  { value: 'text' as const, label: 'Text only', icon: Type },
  { value: 'text_image' as const, label: 'Text + image', icon: LayoutTemplate },
  { value: 'image' as const, label: 'Image', icon: ImageIcon },
];

interface MiddleLayoutTabsProps {
  value: MiddleLayoutVariant;
  onChange: (variant: MiddleLayoutVariant) => void;
}

export function MiddleLayoutTabs({ value, onChange }: MiddleLayoutTabsProps) {
  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">Middle layout</p>
      <IconToggleRow
        showLabel
        options={VARIANT_OPTIONS}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
