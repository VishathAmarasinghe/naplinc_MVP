import { useEffect } from 'react';
import { CanvasPanel } from './layout/CanvasPanel.tsx';
import { ChatPanel } from './layout/ChatPanel.tsx';
import { TopBar } from './layout/TopBar.tsx';
import { useProject } from './state/projectStore.ts';

export function App() {
  const init = useProject((s) => s.init);
  const toast = useProject((s) => s.toast);
  const showToast = useProject((s) => s.showToast);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <div className="app">
      <TopBar />
      <main className="panels">
        <CanvasPanel />
        <ChatPanel />
      </main>
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button type="button" aria-label="Dismiss" onClick={() => showToast(null)}>×</button>
        </div>
      )}
    </div>
  );
}
