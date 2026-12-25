import { useState } from 'react';
import { House } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useProject } from '../state/projectStore.ts';
import { NewPostDialog } from './NewPostDialog.tsx';

/** The mark and name of the app; with a post open also the way home, the other posts and an empty new one. */
export function TopBar() {
  const projects = useProject((s) => s.projects);
  const meta = useProject((s) => s.meta);
  const load = useProject((s) => s.load);
  const goHome = useProject((s) => s.goHome);
  const [creating, setCreating] = useState(false);
  const items = projects.map((p) => ({ value: p.id, label: p.name }));

  return (
    <header className="flex h-13 shrink-0 items-center gap-4 border-b bg-background px-4">
      <span className="flex items-center gap-2.5 font-heading text-sm font-semibold whitespace-nowrap">
        <img src="/naplinc.svg" alt="Naplinc" className="size-6" />
        Visual builder
      </span>
      {meta && (
        <>
          <Separator orientation="vertical" className="h-6 data-vertical:self-center" />
          <Button variant="ghost" onClick={() => void goHome()}><House /> Home</Button>
          <div className="flex min-w-0 items-center gap-2">
            <Label htmlFor="project-picker" className="text-muted-foreground">Post</Label>
            <Select items={items} value={meta.id} onValueChange={(id) => id && void load(id as string)}>
              <SelectTrigger id="project-picker" aria-label="Post" className="w-64"><SelectValue placeholder="Choose a post" /></SelectTrigger>
              <SelectContent>
                {items.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={() => setCreating(true)}>New post</Button>
        </>
      )}
      <NewPostDialog open={creating} onOpenChange={setCreating} />
    </header>
  );
}
