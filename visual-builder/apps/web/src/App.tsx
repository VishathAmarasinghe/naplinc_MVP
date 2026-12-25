import { useEffect } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CanvasPanel } from './layout/CanvasPanel.tsx';
import { ChatPanel } from './layout/ChatPanel.tsx';
import { SidePanel } from './layout/SidePanel.tsx';
import { TopBar } from './layout/TopBar.tsx';
import { StartPage } from './start/StartPage.tsx';
import { useProject } from './state/projectStore.ts';

export function App() {
  const init = useProject((s) => s.init);
  const followAddress = useProject((s) => s.followAddress);
  const starting = useProject((s) => s.starting);
  const hasProject = useProject((s) => s.meta !== null);
  const message = useProject((s) => s.toast);
  const showToast = useProject((s) => s.showToast);

  useEffect(() => {
    void init();
  }, [init]);

  // Back, Forward, and an address changed by hand; popstate comes with all of them.
  useEffect(() => {
    const follow = () => void followAddress();
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, [followAddress]);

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
      {hasProject ? (
        <main className="flex min-h-0 flex-1">
          <SidePanel />
          <CanvasPanel />
          <ChatPanel />
        </main>
      ) : !starting && <StartPage />}
      <Toaster position="bottom-center" />
    </div>
    </TooltipProvider>
  );
}
