'use client';

import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import {
  AlignCenter,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  CornerDownRight,
} from 'lucide-react';
import type { SwipePlacement } from '@/lib/editor/carousel-document/intro-layout';

const PLACEMENT_OPTIONS = [
  { value: 'bottom_right' as const, label: 'Bottom right', icon: CornerDownRight },
  { value: 'bottom_left' as const, label: 'Bottom left', icon: CornerDownLeft },
  { value: 'after_content' as const, label: 'After content', icon: ArrowDown },
  { value: 'before_content' as const, label: 'Before content', icon: ArrowUp },
  { value: 'in_flow' as const, label: 'In content flow', icon: AlignCenter },
];

interface IntroSwipePlacementProps {
  value: SwipePlacement;
  onChange: (placement: SwipePlacement) => void;
  disabledPlacements?: readonly SwipePlacement[];
  title?: string;
  isOutro?: boolean;
}

export function IntroSwipePlacement({
  value,
  onChange,
  disabledPlacements = [],
  title = 'Swipe placement',
  isOutro = false,
}: IntroSwipePlacementProps) {
  const bottomLeftDisabled = disabledPlacements.includes('bottom_left');

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-medium text-muted-foreground">{title}</p>
      <IconToggleRow
        options={PLACEMENT_OPTIONS}
        value={value}
        onChange={onChange}
        disabledValues={disabledPlacements}
      />
      {bottomLeftDisabled ? (
        <p className="text-[10px] text-muted-foreground">
          Bottom left is unavailable while handle intro uses the bottom row. Use bottom right
          to place {isOutro ? 'the call to action' : 'swipe'} beside your handle.
        </p>
      ) : (
        <p className="text-[10px] text-muted-foreground">
          In-flow placement follows slide text alignment (left, center, or right).
        </p>
      )}
    </div>
  );
}
