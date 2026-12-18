'use client';

import { Button } from '@/components/ui/button';
import {
  CornerStyleControls,
  CounterStyleControls,
} from '@/components/editor/left-sidebar/counter-corners/chrome-style-controls';
import { SidebarSection } from '@/components/editor/left-sidebar/sidebar-section';
import { useSlideChromeStore } from '@/store/slide-chrome-store';

export function CounterCornersPanel() {
  const counter = useSlideChromeStore((s) => s.counter);
  const corner = useSlideChromeStore((s) => s.corner);
  const setCounter = useSlideChromeStore((s) => s.setCounter);
  const setCorner = useSlideChromeStore((s) => s.setCorner);
  const resetCounter = useSlideChromeStore((s) => s.resetCounter);
  const resetCorner = useSlideChromeStore((s) => s.resetCorner);

  return (
    <SidebarSection title="COUNTER & CORNERS" defaultOpen>
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground">Slide counter</p>
          <p className="text-[10px] text-muted-foreground">
            Shown on middle slides when the counter is enabled for that slide.
          </p>
        </div>

        <CounterStyleControls
          shape={counter.shape}
          fill={counter.fill}
          borderRadius={counter.borderRadius}
          onShapeChange={(shape) => setCounter({ shape })}
          onFillChange={(fill) => setCounter({ fill })}
          onBorderRadiusChange={(borderRadius) => setCounter({ borderRadius })}
        />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 w-full text-xs text-muted-foreground"
          onClick={() => resetCounter()}
        >
          Reset counter style
        </Button>

        <div className="space-y-2 pt-1">
          <p className="text-xs font-medium text-foreground">Corner element</p>
          <p className="text-[10px] text-muted-foreground">
            Rectangle badge on intro slides. Edit swipe text on the slide inside the shape.
          </p>
        </div>

        <CornerStyleControls style={corner} onChange={setCorner} />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 w-full text-xs text-muted-foreground"
          onClick={() => resetCorner()}
        >
          Reset corner style
        </Button>
      </div>
    </SidebarSection>
  );
}
