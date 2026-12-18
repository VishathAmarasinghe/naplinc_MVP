import { DebugPanel } from '../debug/DebugPanel.tsx';

/** Chat area (40%), with the collapsible Debug panel under it. Chat is built from shadcn AI Elements in spec 04. */
export function ChatPanel() {
  return (
    <aside data-testid="chat-panel" aria-label="Chat" className="flex min-w-0 basis-2/5 flex-col border-l bg-background">
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">Chat comes in step 4.</p>
      </div>
      <DebugPanel />
    </aside>
  );
}
