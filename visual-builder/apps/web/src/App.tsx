import { useEffect } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CanvasPanel } from './layout/CanvasPanel.tsx';
import { ChatPanel } from './layout/ChatPanel.tsx';
import { TopBar } from './layout/TopBar.tsx';
import { useProject } from './state/projectStore.ts';

export function App() {
  const init = useProject((s) => s.init);
  const message = useProject((s) => s.toast);
  const showToast = useProject((s) => s.showToast);

  useEffect(() => {
    void init();
  }, [init]);

  // The store holds the latest message; sonner shows it.
  useEffect(() => {
    if (!message) return;
    toast(message);
    showToast(null);
  }, [message, showToast]);

  return (
    <TooltipProvider>
    <div className="flex h-screen flex-col bg-muted/40 text-foreground">
      <TopBar />
      <main className="flex min-h-0 flex-1">
        <CanvasPanel />
        <ChatPanel />
      </main>
      <Toaster position="bottom-center" />
    </div>
    </TooltipProvider>
  );
}
