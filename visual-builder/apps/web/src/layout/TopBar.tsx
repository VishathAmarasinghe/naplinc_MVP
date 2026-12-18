import { useState } from 'react';
import { useProject } from '../state/projectStore.ts';
import { NewProjectDialog } from './NewProjectDialog.tsx';

export function TopBar() {
  const projects = useProject((s) => s.projects);
  const meta = useProject((s) => s.meta);
  const load = useProject((s) => s.load);
  const [creating, setCreating] = useState(false);

  return (
    <header className="topbar">
      <strong className="brand">Visual builder</strong>
      <label className="field">
        <span>Project</span>
        <select value={meta?.id ?? ''} onChange={(e) => e.target.value && void load(e.target.value)}>
          {!meta && <option value="">Choose a project</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => setCreating(true)}>New project</button>
      <label className="field">
        <span>Scenario</span>
        <select disabled value="">
          <option value="">Coming in step 7</option>
        </select>
      </label>
      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
    </header>
  );
}
