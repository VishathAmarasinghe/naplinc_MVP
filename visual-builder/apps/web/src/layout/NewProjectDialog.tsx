import { useState, type FormEvent } from 'react';
import { useProject } from '../state/projectStore.ts';

/** In-page dialog (no browser dialogs anywhere in the app). */
export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const createProject = useProject((s) => s.createProject);
  const [name, setName] = useState('');
  const [format, setFormat] = useState<'single' | 'carousel'>('single');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    await createProject(name.trim(), format);
    setBusy(false);
    onClose();
  }

  return (
    <div className="backdrop" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="new-project-title" onSubmit={submit}>
        <h2 id="new-project-title">New project</h2>
        <label className="stack">
          <span>Name</span>
          <input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset>
          <legend>Format</legend>
          <label><input type="radio" name="format" checked={format === 'single'} onChange={() => setFormat('single')} /> Single post</label>
          <label><input type="radio" name="format" checked={format === 'carousel'} onChange={() => setFormat('carousel')} /> Carousel</label>
        </fieldset>
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || !name.trim()}>Create</button>
        </div>
      </form>
    </div>
  );
}
