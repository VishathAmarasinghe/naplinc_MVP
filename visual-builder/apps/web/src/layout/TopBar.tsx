import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useProject } from '../state/projectStore.ts';
import { NewProjectDialog } from './NewProjectDialog.tsx';

export function TopBar() {
  const projects = useProject((s) => s.projects);
  const meta = useProject((s) => s.meta);
  const load = useProject((s) => s.load);
  const [creating, setCreating] = useState(false);
  const items = projects.map((p) => ({ value: p.id, label: p.name }));

  return (
    <header className="flex items-center gap-4 border-b bg-background px-4 py-2">
      <span className="font-heading text-sm font-semibold">Visual builder</span>
      <Separator orientation="vertical" className="h-6" />
      <div className="flex items-center gap-2">
        <Label htmlFor="project-picker" className="text-muted-foreground">Project</Label>
        <Select items={items} value={meta?.id ?? null} onValueChange={(id) => id && void load(id as string)}>
          <SelectTrigger id="project-picker" aria-label="Project" className="w-64">
            <SelectValue placeholder="Choose a project" />
          </SelectTrigger>
          <SelectContent>
            {items.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button onClick={() => setCreating(true)}>New project</Button>
      <div className="ml-auto flex items-center gap-2">
        <Label htmlFor="scenario-picker" className="text-muted-foreground">Scenario</Label>
        <Select disabled value={null}>
          <SelectTrigger id="scenario-picker" aria-label="Scenario" className="w-48">
            <SelectValue placeholder="Coming in step 7" />
          </SelectTrigger>
          <SelectContent />
        </Select>
      </div>
      <NewProjectDialog open={creating} onOpenChange={setCreating} />
    </header>
  );
}
