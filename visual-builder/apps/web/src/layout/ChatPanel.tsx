import { Chat } from '../chat/ChatPanel.tsx';
import { DebugPanel } from '../debug/DebugPanel.tsx';

/** Chat area (40%), with the collapsible Debug panel under it. */
export function ChatPanel() {
  return (
    <aside data-testid="chat-panel" aria-label="Chat" className="flex min-w-0 basis-2/5 flex-col border-l bg-background">
      <Chat />
      <DebugPanel />
    </aside>
  );
}
