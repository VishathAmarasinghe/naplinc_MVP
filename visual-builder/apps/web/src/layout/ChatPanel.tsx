import { X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Chat } from '../chat/ChatPanel.tsx';
import { DebugPanel } from '../debug/DebugPanel.tsx';
import { CHAT, setChatWidth, useUi } from '../editor/ui.ts';

/** The chat at the right, as wide as the user drags it, with the collapsible Debug panel under it. Closing it stops nothing and keeps a half-written message. */
export function ChatPanel() {
  const shown = useUi((s) => s.chat);
  const width = useUi((s) => s.chatWidth);
  return (
    <aside data-testid="chat-panel" aria-label="Chat" className={cn('relative shrink-0 flex-col border-l bg-background', shown ? 'flex' : 'hidden')} style={{ width }}>
      <Grip width={width} />
      <header className="flex items-center justify-between border-b py-1.5 pr-2 pl-4">
        <h2 className="font-heading text-sm font-semibold">Chat</h2>
        <Button size="icon-sm" variant="ghost" aria-label="Close the chat" onClick={() => useUi.setState({ chat: false })}><X /></Button>
      </header>
      <Chat />
      <DebugPanel />
    </aside>
  );
}

function Grip({ width }: { width: number }) {
  const from = useRef<{ x: number; width: number } | null>(null);
  const end = () => { from.current = null; };
  return (
    <div
      role="separator" aria-orientation="vertical" aria-label="Width of the chat" aria-valuenow={width} aria-valuemin={CHAT.min} aria-valuemax={CHAT.max} tabIndex={0}
      className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none outline-none hover:bg-primary/20 focus-visible:bg-primary/30"
      onPointerDown={(e) => { from.current = { x: e.clientX, width }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (from.current) setChatWidth(from.current.width + from.current.x - e.clientX); }}
      onPointerUp={end} onPointerCancel={end}
      onDoubleClick={() => setChatWidth(CHAT.start)}
      onKeyDown={(e) => { const by = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0; if (by) { e.preventDefault(); e.stopPropagation(); setChatWidth(width + by); } }}
    />
  );
}
