import { addPicture } from '../editor/add.ts';
import { useEditor } from '../editor/store.ts';
import { UploadButton } from './UploadButton.tsx';

/** The pictures of this post: a new one from the computer, or one that is here already. A click puts it on the page. */
export function PicturesPanel() {
  const assets = useEditor((s) => s.loaded?.assets);
  const ctx = useEditor((s) => s.loaded?.ctx);
  const list = Object.values(assets ?? {}).reverse();
  return (
    <div className="space-y-4">
      <UploadButton label="Add image" variant="secondary" onUploaded={addPicture} />
      <p className="text-xs text-muted-foreground">PNG, JPEG or WebP. You can also drop a picture on the post, or paste one.</p>
      {list.length ? (
        <ul aria-label="Pictures" className="grid grid-cols-2 gap-2">
          {list.map((a, i) => (
            <li key={a.id}>
              <button type="button" aria-label={`Add picture ${list.length - i}`} onClick={() => addPicture(a)} className="block aspect-square w-full overflow-hidden rounded-lg border bg-muted outline-none hover:ring-2 hover:ring-ring focus-visible:ring-3 focus-visible:ring-ring/50">
                <img src={ctx?.assetUrl(a.id)} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
