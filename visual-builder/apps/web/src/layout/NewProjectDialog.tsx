import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useProject } from '../state/projectStore.ts';

type Format = 'single' | 'carousel';

/** In-page dialog (no browser dialogs anywhere in the app). */
export function NewProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const createProject = useProject((s) => s.createProject);
  const [name, setName] = useState('');
  const [format, setFormat] = useState<Format>('single');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    await createProject(name.trim(), format);
    setBusy(false);
    setName('');
    setFormat('single');
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>A single post or a carousel of up to 8 pages.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="project-name">Name</Label>
            <Input id="project-name" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Format</Label>
            <RadioGroup value={format} onValueChange={(v) => setFormat(v as Format)} className="flex gap-6">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="single" id="format-single" />
                <Label htmlFor="format-single" className="font-normal">Single post</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="carousel" id="format-carousel" />
                <Label htmlFor="format-carousel" className="font-normal">Carousel</Label>
              </div>
            </RadioGroup>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || !name.trim()}>Create</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
