'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftIcon,
  ImageIcon,
  MessageSquareIcon,
  SendIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';

type LinkedInImageMode = 'landscape' | 'square' | 'portrait' | 'carousel';

const IMAGE_SPECS: Record<
  LinkedInImageMode,
  { label: string; w: number; h: number; ratio: string }
> = {
  landscape: { label: 'Landscape', w: 1200, h: 627, ratio: '1.91:1' },
  square: { label: 'Square', w: 1080, h: 1080, ratio: '1:1' },
  portrait: { label: 'Portrait', w: 1080, h: 1350, ratio: '4:5' },
  carousel: { label: 'Carousel Slide', w: 1080, h: 1080, ratio: '1:1' },
};

type ChatMessage = { id: string; role: 'agent' | 'user'; text: string; ts: string };

const MIN_ZOOM = 10;
const CANVAS_PADDING = 32;

/** Fits the canvas to the space available until the user picks a zoom level. */
function useCanvasZoom(spec: { w: number; h: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [area, setArea] = React.useState<{ width: number; height: number } | null>(null);
  const [choice, setChoice] = React.useState<number | null>(null);
  // Below `xl` the panels stack and the area grows with the canvas, so only its width counts.
  const fixedHeight = useMediaQuery('(min-width: 80rem)', true);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setArea({ width: el.offsetWidth, height: el.offsetHeight }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fit = React.useMemo(() => {
    if (!area) return 50;
    const byWidth = (area.width - CANVAS_PADDING) / spec.w;
    const byHeight = fixedHeight ? (area.height - CANVAS_PADDING) / spec.h : 1;
    return Math.max(MIN_ZOOM, Math.floor(Math.min(byWidth, byHeight, 1) * 100));
  }, [area, fixedHeight, spec.w, spec.h]);

  return {
    ref,
    zoom: choice ?? fit,
    setZoom: setChoice,
    isFit: choice === null,
    fitZoom: () => setChoice(null),
  };
}

export default function ImageStudioPage() {
  const router = useRouter();

  const [mode, setMode] = React.useState<LinkedInImageMode>('square');
  const spec = IMAGE_SPECS[mode];

  const { ref: canvasAreaRef, zoom, setZoom, isFit, fitZoom } = useCanvasZoom(spec);
  const [bg, setBg] = React.useState<'light' | 'dark'>('light');
  const [accent, setAccent] = React.useState<'primary' | 'secondary'>('primary');

  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: 'm1',
      role: 'agent',
      ts: 'Now',
      text: 'Describe The Visual You Want. You Can Also Ask Me To Match Your Post Tone And Brand Direction.',
    },
  ]);
  const [chatDraft, setChatDraft] = React.useState('');

  const handleSend = () => {
    const t = chatDraft.trim();
    if (!t) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: t, ts: 'Now' }]);
    setChatDraft('');
    // UI Only: agent reply placeholder
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          ts: 'Now',
          text: 'Got It. Next, The Agentic Workflow Will Produce A Visual Brief, Layout, And Editable Canvas.',
        },
      ]);
    }, 400);
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-background">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
        <Button variant="ghost" size="icon" aria-label="Back" onClick={() => router.back()}>
          <ArrowLeftIcon />
        </Button>
        <h6 className="text-lg tracking-tight font-semibold flex-1">Image Studio</h6>
        <Badge variant="outline" className="border-primary/40 text-primary">
          <ImageIcon data-icon="inline-start" />
          {`${spec.label} · ${spec.w} × ${spec.h} · ${spec.ratio}`}
        </Badge>
        <Button disabled>
          <SparklesIcon data-icon="inline-start" />
          Start Agents
        </Button>
      </header>

      <div className="flex-1 grid grid-cols-1 gap-4 overflow-auto p-4 min-h-0 xl:grid-cols-[17rem_minmax(0,1fr)_18.5rem] xl:grid-rows-[minmax(0,1fr)] 2xl:grid-cols-[19rem_minmax(0,1fr)_21rem]">
        {/* Left: Customization Panel */}
        <div className="border bg-card text-card-foreground rounded-xl p-4 flex min-w-0 flex-col xl:min-h-0 xl:overflow-y-auto">
          <div className="flex gap-2 items-center mb-2">
            <SlidersHorizontalIcon className="size-5 text-primary" />
            <h6 className="text-base font-semibold">Customization</h6>
          </div>
          <Separator className="mb-4" />

          <span className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
            LinkedIn Size
          </span>
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="LinkedIn size"
            className="mt-2 mb-4 flex-wrap"
            value={[mode]}
            onValueChange={(v) => {
              if (!v[0]) return;
              setMode(v[0] as LinkedInImageMode);
              fitZoom();
            }}
          >
            <ToggleGroupItem value="landscape">Landscape</ToggleGroupItem>
            <ToggleGroupItem value="square">Square</ToggleGroupItem>
            <ToggleGroupItem value="portrait">Portrait</ToggleGroupItem>
            <ToggleGroupItem value="carousel">Carousel</ToggleGroupItem>
          </ToggleGroup>

          <span className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
            Zoom
          </span>
          <div className="flex gap-2 items-center mt-2 mb-4">
            <Slider
              value={zoom}
              onValueChange={(v) => setZoom(v as number)}
              min={MIN_ZOOM}
              max={120}
              step={1}
              aria-label="Zoom"
            />
            <Badge variant="outline" className="min-w-12 tabular-nums">{`${zoom}%`}</Badge>
            <Button variant="outline" size="xs" aria-pressed={isFit} onClick={fitZoom}>
              Fit
            </Button>
          </div>

          <span className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
            Background
          </span>
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="Background"
            className="mt-2 mb-4 flex-wrap"
            value={[bg]}
            onValueChange={(v) => v[0] && setBg(v[0] as 'light' | 'dark')}
          >
            <ToggleGroupItem value="light">Light</ToggleGroupItem>
            <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
          </ToggleGroup>

          <span className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
            Accent
          </span>
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="Accent"
            className="mt-2 mb-4 flex-wrap"
            value={[accent]}
            onValueChange={(v) => v[0] && setAccent(v[0] as 'primary' | 'secondary')}
          >
            <ToggleGroupItem value="primary">Primary</ToggleGroupItem>
            <ToggleGroupItem value="secondary">Secondary</ToggleGroupItem>
          </ToggleGroup>

          <div className="flex-1" />
          <span className="text-xs text-muted-foreground leading-relaxed">
            This Is The Frontend Shell For The Agentic Visual Pipeline. Next, The Agents Will Fill
            The Canvas With A Structured Layout You Can Edit Without Limits.
          </span>
        </div>

        {/* Middle: Canvas */}
        <div className="border text-card-foreground rounded-xl p-4 flex min-w-0 flex-col xl:min-h-0 xl:overflow-y-auto bg-card/95">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h6 className="text-base font-semibold">Canvas</h6>
            <div className="flex gap-2 items-center flex-wrap">
              <Badge variant="outline">{`${spec.w} × ${spec.h}`}</Badge>
              <Badge variant="outline">{`Ratio ${spec.ratio}`}</Badge>
            </div>
          </div>
          <Separator className="my-4" />

          <div
            ref={canvasAreaRef}
            className="flex min-h-80 flex-1 overflow-auto rounded-xl bg-muted p-4"
          >
            {/* Sized to the zoomed canvas so scrolling matches what is visible. */}
            <div
              className="relative m-auto shrink-0"
              style={{ width: (spec.w * zoom) / 100, height: (spec.h * zoom) / 100 }}
            >
              <div
                className={cn(
                  'absolute top-0 left-0 origin-top-left overflow-hidden rounded-2xl border border-primary/35 bg-background text-foreground shadow-lg',
                  bg === 'dark' && 'dark',
                )}
                style={{ width: spec.w, height: spec.h, transform: `scale(${zoom / 100})` }}
              >
                <div
                  className={cn(
                    'absolute inset-0 bg-radial-[circle_800px_at_20%_15%] to-transparent to-55%',
                    accent === 'primary' ? 'from-primary/20' : 'from-info/20',
                  )}
                />
                <div className="flex flex-col gap-2 relative p-6">
                  <h5 className="text-xl tracking-tight font-semibold">Your Visual Canvas</h5>
                  <p className="text-sm text-muted-foreground max-w-130 leading-relaxed">
                    Agents Will Generate A Layout Model And Fill This Canvas With Editable Cards,
                    Typography, Colors, And Assets.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div
                        className="border text-card-foreground p-4 rounded-xl border-primary/18 bg-card/75"
                        key={i}
                      >
                        <p className="text-sm font-semibold">Card {i + 1}</p>
                        <span className="text-xs text-muted-foreground">Placeholder Content</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Agentic Workflow + Chat */}
        <div className="border text-card-foreground rounded-xl p-4 flex min-w-0 flex-col xl:min-h-0 xl:overflow-y-auto border-primary/35 bg-primary/5">
          <div className="flex gap-2 items-center mb-2">
            <MessageSquareIcon className="size-5 text-primary" />
            <h6 className="text-base font-semibold flex-1">Agentic Workflow</h6>
            <Badge
              variant="outline"
              className="border-primary/40 text-primary xl:hidden 2xl:inline-flex"
            >
              Streaming UI
            </Badge>
          </div>
          <Separator className="mb-4" />

          <div className="flex flex-col gap-2.5 mb-4">
            {[
              'Context Agent',
              'Visual Strategist',
              'Template Designer',
              'Grid Layout Agent',
              'Card Content Agent',
              'Layout Assembler',
            ].map((label, idx) => (
              <div
                className={cn(
                  'flex gap-2 items-center rounded-xl px-2.5 py-2 border border-primary/18',
                  idx === 0 ? 'bg-primary/12' : 'bg-transparent',
                )}
                key={label}
              >
                <div
                  className={cn(
                    'w-2.5 h-2.5 rounded-full',
                    idx === 0 ? 'bg-primary' : 'bg-primary/25',
                  )}
                />
                <p className="text-sm font-semibold text-primary">{label}</p>
                <div className="flex-1" />
                <Badge>{idx === 0 ? 'Active' : 'Waiting'}</Badge>
              </div>
            ))}
          </div>

          <span className="text-xs tracking-wide uppercase text-primary font-semibold">Chat</span>
          <div className="flex-1 min-h-0 overflow-auto mt-2 pr-1">
            <div className="flex flex-col gap-2.5">
              {messages.map((m) => (
                <div
                  className={cn(
                    'p-2.5 rounded-xl border border-primary/16',
                    m.role === 'user' ? 'bg-primary/14' : 'bg-card/85',
                  )}
                  key={m.id}
                >
                  <div className="flex gap-2 items-baseline">
                    <span className="text-xs font-semibold text-primary">
                      {m.role === 'user' ? 'You' : 'Agent'}
                    </span>
                    <span className="text-xs text-muted-foreground">{m.ts}</span>
                  </div>
                  <p className="text-sm mt-1 leading-relaxed">{m.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <InputGroup>
              <InputGroupAddon>
                <SparklesIcon />
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Message the agents"
                placeholder="Message The Agents…"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label="Send" onClick={handleSend}>
                  <SendIcon />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <div className="flex justify-between mt-2">
              <span className="text-xs text-muted-foreground">
                UI Only. Backend Agentic Streaming Will Plug In Next.
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMessages((prev) => prev.slice(0, 1))}
              >
                Clear
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
