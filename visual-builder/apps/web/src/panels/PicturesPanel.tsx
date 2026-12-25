import { PICTURE_FRAMES, PICTURE_GRIDS } from '@vb/schema';
import { addFrame, addGrid, usePicture, waitingFrame } from '../editor/add.ts';
import { useEditor } from '../editor/store.ts';
import { PictureButton } from '../editor/ui/filling.tsx';
import { FramePicture } from '../editor/ui/frame-choice.tsx';
import { PanelTitle } from './controls.tsx';
import { UploadButton } from './UploadButton.tsx';

const put = usePicture;

/** The pictures of this post, and frames and grids to put pictures into. A click puts a picture on the page, or into the frame that waits for one. */
export function PicturesPanel() {
  const assets = useEditor((s) => s.loaded?.assets);
  const ctx = useEditor((s) => s.loaded?.ctx);
  useEditor((s) => s.view?.design);
  useEditor((s) => s.chosen);
  const list = Object.values(assets ?? {}).reverse();
  const waits = !!waitingFrame();
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <UploadButton label="Add image" variant="secondary" onUploaded={put} />
        <p className="text-xs text-muted-foreground">{waits ? 'The next picture goes into the empty frame on the post.' : 'PNG, JPEG or WebP. You can also drop a picture on the post, or paste one.'}</p>
        {list.length ? (
          <ul aria-label="Pictures" className="grid grid-cols-2 gap-2">
            {list.map((a, i) => (
              <li key={a.id}>
                <button type="button" aria-label={`Add picture ${list.length - i}`} onClick={() => put(a)} className="block aspect-square w-full overflow-hidden rounded-lg border bg-muted outline-none hover:ring-2 hover:ring-ring focus-visible:ring-3 focus-visible:ring-ring/50">
                  <img src={ctx?.assetUrl(a.id)} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="space-y-2">
        <PanelTitle>Frames</PanelTitle>
        <div className="grid grid-cols-4 gap-1.5">
          {PICTURE_FRAMES.map((f) => <PictureButton key={f.slug} label={`Frame ${f.name.toLowerCase()}`} onClick={() => addFrame(f)}><span className="block aspect-square w-full p-2 text-muted-foreground"><FramePicture shape={f.shape} w={f.w} h={f.h} /></span></PictureButton>)}
        </div>
      </div>
      <div className="space-y-2">
        <PanelTitle>Grids</PanelTitle>
        <div className="grid grid-cols-3 gap-1.5">
          {PICTURE_GRIDS.map((g) => (
            <PictureButton key={g.slug} label={`Grid ${g.name}`} onClick={() => addGrid(g)}>
              <svg viewBox="-6 -6 112 112" className="aspect-square w-full p-1 text-muted-foreground" fill="currentColor" aria-hidden>{g.cells.map(([x, y, w, h], i) => <rect key={i} x={x * 102} y={y * 102} width={w * 102 - 4} height={h * 102 - 4} rx={2} />)}</svg>
            </PictureButton>
          ))}
        </div>
      </div>
    </div>
  );
}
