# Handover: phase 2b, the look and adding

*Written 2026-12-25. Read `handover-design-tools.md` first (folders, how to run, owner's rules), then `handover-phase-2a.md`.*

## State in short

- **Built, tested, committed and merged to `main`** (2026-12-25). Next is 2c (charts and tables), only on command.
- No paid runs were made.

| "Done when" (plan section 7) | Result, 2026-12-25 |
| --- | --- |
| Every palette and background on 20 real posts stays readable or warns | Each of the 60 palettes, 15 gradients, 22 patterns and 5 textures was put on one of 20 copied posts in turn (not every one on every post). 21 of the 60 palettes and 10 of the 42 backgrounds gave a warning. 60 pictures without a warning were looked at, and all read well |
| Every shape, frame and block can be added, recoloured and undone | Added and undone: all 82 shapes, 14 lines, 42 decorations and 10 blocks. All 13 frames were added, filled and deleted. Recolouring was tried on one shape, not on each |
| The export equals the canvas | Yes for all 13 frames with a picture, and for a filled grid with round corners (`add`). Also for the 72 templates (`export-same`) |

- **Browser tests:** all pass. The last change (small previews of the infographic blocks) came after most of them; `add`, `blocks`, `icons` and `shell` were run again after it. The sweep over the 72 templates: 2,883 parts dragged and 2,883 stretched, none wrong (`drag-all`, `resize-all`, 33 minutes). The 20 saved posts were not in this sweep; they were in that of 2a.
- **Unit tests:** all pass. Three hit the 5-second limit on a busy computer and passed alone.

## The owner's list of 2026-12-25

| Asked | Done |
| --- | --- |
| Colours panel with clear names | Own panel; "Background", "Boxes", "Text", "Accent" … instead of `bg`, `panel`, `ink`. The same names in every colour picker, in the picture settings and for infographic blocks |
| Patterns and textures as in the carousel | Panel Background: 22 patterns, 15 gradients, 5 textures, picture, layers, each with settings |
| Border radius for pictures | Slider "Round corners": in the bar over the post, in Settings and in Position. For square and round frames; other shapes have none |
| Rename, copy, duplicate of recent works | Three dots on each card: Rename, Duplicate, Move to bin. One action covers "copy" and "duplicate", as in the carousel. Bin with "Put back"; after 30 days a post is removed for good, when the server starts |
| Rotation of gradients | Eight arrow buttons and a slider, for the background and for boxes; also for gradients that were written as CSS |

## What was built

| Part | Where |
| --- | --- |
| Look of the post: one change is one undo step, preview on pointing | `apps/web/src/editor/whole.ts`, `panels/{ColoursPanel,FontsPanel,BackgroundPanel}.tsx` |
| "Hard to read" in the top bar, with repair | `editor/reading.ts`, `editor/ui/hard-to-read.tsx`; server `POST /api/projects/:id/reading`; `packages/agent/src/review/reading.ts` |
| Text: three kinds and 7 ready groups | `panels/TextPanel.tsx`, `editor/text-groups.ts` |
| Elements: shapes, lines, icons, infographic blocks, decorations, emoji | `panels/ElementsPanel.tsx`, `editor/add.ts`, `schema/src/shapes.ts` |
| Straight lines that get longer without stretching their ends | `ops/src/lines.ts`, `editor/ui/line-fields.tsx` |
| Frames and grids; an empty frame has the picture id `empty` | `schema/src/frames.ts`, `renderer/src/nodes/{image,crop}.ts`, `panels/PicturesPanel.tsx`, `editor/ui/frame-choice.tsx` |
| Own palettes, one list for the whole server | server `routes/palettes.ts`, file `palettes.json` in the workspace |
| Rename, copy, bin | `packages/store`, server `routes/projects.ts` and `recent.ts`, `start/RecentWorks.tsx` |

`panels/ThemePanel.tsx` is gone; the brand's themes are the group "Brand" in Colours.

## Good to know

- A photo goes into the selected empty frame, else the first empty one on the page, else on the page by itself. A file dropped on an empty frame fills it. The export says when frames are still empty; it does not stop.
- A free infographic block has handles for its width (at least 240). Its height follows its content.
- A new decoration takes the corner where it covers the least.
- A post the agents work on cannot go into the bin; the message says so.
- A light gradient under light text warns and offers a colour that reads. It does not change the words by itself.
- Not checked: the new panels with a screen reader, and other browsers than Chromium.
- Browser tests: `e2e/look.spec.ts` (colours, fonts, background), `e2e/add.spec.ts` (everything that can be added), `e2e/start.spec.ts` (menu and bin).
