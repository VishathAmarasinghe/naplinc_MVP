import { useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { PostTemplateCard } from '@vb/schema';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useProject } from '../state/projectStore.ts';
import { DENSITY_NAMES, freeName, tagName } from './gallery.ts';
import { useTemplates } from './templatesStore.ts';

/** One template, large, and a new post from it. */
export function TemplateDialog({ template: t, onClose }: { template: PostTemplateCard; onClose: () => void }) {
  const start = useProject((s) => s.startFromTemplate);
  const [name, setName] = useState(() => freeName(t.name, useProject.getState().projects.map((p) => p.name)));
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    const made = await start(t.slug, name.trim());
    setBusy(false);
    if (!made) return;
    onClose();
    // The new post gets the room.
    useTemplates.getState().setOpen(false);
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-5xl sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:gap-6">
        <img src={t.picture} alt={`The template ${t.name}`} className="aspect-4/5 max-h-[80vh] w-full rounded-lg border bg-muted object-contain" />
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-4 sm:pt-4">
          <DialogHeader>
            <DialogTitle>{t.name}</DialogTitle>
            <DialogDescription>{t.about}</DialogDescription>
          </DialogHeader>
          <p><span className="font-medium">Good for: </span>{t.useCases}</p>
          <div className="flex flex-wrap gap-1">
            {t.styleTags.map((s) => <Badge key={s} variant="secondary">{tagName(s)}</Badge>)}
            <Badge variant="outline">{DENSITY_NAMES[t.density]}</Badge>
          </div>
          {t.watchOut.map((w) => <p key={w} className="rounded-lg bg-muted p-2.5">{w}</p>)}
          <div className="grid gap-2 sm:mt-auto">
            <Label htmlFor="template-post-name">Name of the new post</Label>
            <Input id="template-post-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" disabled={busy || !name.trim()}>{busy && <LoaderCircle className="animate-spin" />} Start with this</Button>
            <p className="text-xs text-muted-foreground">Makes a new post with sample words you can change. Your other posts stay as they are.</p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
