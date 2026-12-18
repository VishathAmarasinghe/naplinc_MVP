'use client';

import { ImageIcon, LayoutTemplate, User } from 'lucide-react';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import type { IntroLayoutVariant } from '@/lib/editor/carousel-document/intro-layout';
import type { SlideCategory } from '@/lib/editor/types';

const VARIANT_OPTIONS = [
  { value: 'standard' as const, label: 'Basic', icon: LayoutTemplate },
  { value: 'headshot' as const, label: 'Headshot', icon: User },
  { value: 'image' as const, label: 'Image', icon: ImageIcon },
];

interface IntroLayoutTabsProps {
  value: IntroLayoutVariant;
  onChange: (variant: IntroLayoutVariant) => void;
  slideCategory?: SlideCategory;
}

export function IntroLayoutTabs({
  value,
  onChange,
  slideCategory = 'intro',
}: IntroLayoutTabsProps) {
  const layoutLabel = slideCategory === 'outro' ? 'Outro layout' : 'Intro layout';

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">{layoutLabel}</p>
      <IconToggleRow
        showLabel
        options={VARIANT_OPTIONS}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
