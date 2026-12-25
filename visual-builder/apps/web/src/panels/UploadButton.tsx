import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { Asset } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '../api.ts';
import { learn } from '../editor/store.ts';
import { useProject } from '../state/projectStore.ts';

/** Picks an image, uploads it (the server checks type and size), adds it to the project's assets and hands it on. */
export function UploadButton({ label, onUploaded, variant = 'outline' }: { label: string; onUploaded: (asset: Asset) => void; variant?: 'outline' | 'secondary' }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    const { meta, showToast } = useProject.getState();
    if (!meta) return;
    setBusy(true);
    try {
      const asset = await api.uploadAsset(meta.id, file);
      if (useProject.getState().meta?.id !== meta.id) return; // switched project meanwhile
      learn({ assets: { [asset.id]: asset } });
      onUploaded(asset);
    } catch (e) {
      showToast(e instanceof ApiError || e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={`${label} file`}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <Button size="sm" variant={variant} disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus /> {busy ? 'Uploading…' : label}
      </Button>
    </>
  );
}
