import { useState } from 'react';
import { Check, CloudOff, Download, History, LoaderCircle, MessageSquare, Redo2, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useChat } from '../chat/chatStore.ts';
import { useEditor } from '../editor/store.ts';
import { useUi } from '../editor/ui.ts';
import { HardToRead } from '../editor/ui/hard-to-read.tsx';
import { useProject } from '../state/projectStore.ts';
import { ExportDialog } from './ExportDialog.tsx';

/** Name, version and saving of the open post; its older versions, undo and redo, and export. */
export function Toolbar() {
  const meta = useProject((s) => s.meta);
  const undo = useProject((s) => s.undo);
  const redo = useProject((s) => s.redo);
  const canUndo = useEditor((s) => s.view?.canUndo ?? false);
  const canRedo = useEditor((s) => s.view?.canRedo ?? false);
  const chat = useUi((s) => s.chat);
  const working = useChat((s) => s.running);
  const [exporting, setExporting] = useState(false);
  if (!meta) return null;
  return (
    <div className="flex items-center gap-3 border-b bg-background px-4 py-2">
      <span className="truncate font-heading text-sm font-semibold">{meta.name}</span>
      <Badge variant="outline">version {meta.head}</Badge>
      <SaveState />
      <HardToRead />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="icon-sm" aria-label="Versions" title="Older versions" onClick={() => useUi.setState({ history: true })}><History /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={() => void undo()}><Undo2 /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={() => void redo()}><Redo2 /></Button>
        <Button variant="outline" size="sm" onClick={() => setExporting(true)}><Download /> Export</Button>
        {chat ? null : <Button variant="ghost" size="icon-sm" aria-label="Show the chat" title={working ? 'The agents are working' : 'Show the chat'} onClick={() => useUi.setState({ chat: true })}>{working ? <LoaderCircle className="animate-spin" /> : <MessageSquare />}</Button>}
      </div>
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </div>
  );
}

function SaveState() {
  const status = useEditor((s) => s.view?.status ?? 'saved');
  const waiting = useEditor((s) => s.view?.waiting ?? 0);
  const [Icon, text] = status === 'saved' ? [Check, 'Saved'] : status === 'saving' ? [LoaderCircle, 'Saving'] : [CloudOff, `Offline, ${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting`];
  return (
    <span data-testid="save-state" data-save={status} className={cn('flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap', status === 'offline' ? 'text-destructive' : 'text-muted-foreground')}>
      <Icon className={cn('size-3.5', status === 'saving' && 'animate-spin')} />{text}
    </span>
  );
}
