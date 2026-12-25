# Handover: phase 2a, the new editor screen

*Written 2026-12-25, finished the same day. Read `handover-design-tools.md` first (folders, how to run, owner's rules).*

## State in short

- **Built, tested, committed and merged to `main`.** The owner looked at it on 2026-12-25 and asked for fixes and for 2b.
- No paid runs were made.

| "Done when" (plan section 7) | Result, 2026-12-25 |
| --- | --- |
| Every visible part of 72 templates and 20 saved posts moves and stretches, within 1px | Yes. 3,491 drags and 3,462 stretches (`drag-all`, `resize-all`) |
| One undo brings each change back; nothing changes with a reload | Yes, in the same tests |
| The export equals the canvas | Yes. 92 of 92, not one pixel clearly different, after moving, turning and scaling (`export-same`) |
| Nothing is lost when the network stops or the page is reloaded | Yes (`edit`) |
| Old carousels still open | Yes. Six real ones, page by page (`working`) |
| Everything the Inspector could do has a place | Yes (`style-controls`, `image`, `blocks`, `icons`, `background`, `theme`, `tools`) |

- **Browser tests:** the other 24 files, 100 of 100. **Unit tests:** all passed: `packages/agent` 432, the other packages 679, `apps` and `scripts` in the last run. Four hit the 5-second limit on a busy computer and passed alone.
- In the last big sweep 5 of the 184 tests ran out of time, on a very busy computer. None had a wrong result, and all five passed when run again. Run this sweep when little else is running: 30 minutes then, 80 on a busy computer.

## What was built

| Part | Where |
| --- | --- |
| Canvas engine, copied from the carousel editor at `origin/main` 1456b7e and cut down to one page (no links between slides, no slide functions) | `apps/web/src/editor/*.ts` |
| Canvas, frame and handles, floating bar, right-click menu, layers, position, versions, colour and filling pickers | `apps/web/src/editor/ui/` |
| Saving: every edit shows at once, waits in a queue kept in the browser, goes on top when the design changed elsewhere | `editor/saver.ts`, `editor/store.ts` |
| `useProject` is now a thin front: it repeats the state of `useEditor` and keeps its old functions (`applyOps`, `undo`, `select` …). `settled()` finishes and saves everything; chat, export and opening another post call it first | `state/projectStore.ts` |
| Left side: strip with Templates, Photos, Colours, Background, Layers; settings of the selected part over the open panel, with tabs Settings and Position | `layout/SidePanel.tsx`, `panels/PartPanel.tsx`, `panels/PicturesPanel.tsx`, `editor/ui.ts` |
| The old panels, moved to the new engine. Sliders use `editor/live.ts` (`live`, `commit`) | `panels/StylePanel`, `BoxPanel`, `ImagePanel`, `BlockPanel`, `BackgroundPanel`, `ThemePanel` |
| Items inside an infographic block: double-click selects one, `Delete` removes it | `editor/items.ts`, `item` in `editor/store.ts` |
| "Earlier / Later" for a part in a row or stack, instead of the old reorder by dragging | `editor/order.ts` |
| Chat 340px, dragged from 300 to 560, closable, width remembered; "Classic" no longer on the screen | `layout/ChatPanel.tsx`, `chat/ChatPanel.tsx` |
| Toolbar: version, save state, versions, undo, redo, export | `layout/Toolbar.tsx` |
| Server: a batch sent twice is saved once (`batchId`); undo and redo take `from`; answers carry `meta`; `GET /api/projects/:id/versions/:n/picture` | `packages/store`, `apps/server/src/routes/projects.ts` |

Removed: `canvas/{EditorCanvas,Overlay,TextEditBar,Toolbar,bridge,canvasStore,domToRuns,drag,freeMove,reorder,selection,snap,textEdit,usePreview,useSelection}`, `panels/Inspector`, `panels/typeSteps`, `chat/EngineToggle`, with their tests. All are in git at `dea2e29`. `canvas/CanvasView.tsx` stays for the small pages of old carousels and for drafts of the agents.

### Choices made on the way (tell the owner)

- **Layers stays open** when a part is clicked, because it shows the selection itself. The plan says every click shows the settings.
- The bar for text was too long and wrapped over the post, so underline, numbered list, text box and transparency are only in the left panel now. *Position* has only its icon. Looked at again: one row.
- The frame around a part is violet (`#7c3aed`), as the app's black would vanish on dark posts. Looked at on "Bookshelf" and `rail-timeline`: easy to see.
- "Larger / Smaller text" goes by 1px; before it went by the brand's steps.
- "Add image" puts the picture freely on top of the page; before it went into the stack after the selected part.
- An edit made while the design changed elsewhere is kept on top of the newest version; before, it was dropped with a message.

### Changed while testing

- **The post keeps still.** A message of the checks took a second line and made the post smaller in the middle of work. The line has a fixed height now; "No text size clears this" stands over the canvas.
- **The bar is one row** down to 1100px. When the canvas is narrow, Copy style, Highlight, List with dots and Delete are left out of it, and *Edit* is only its icon. The panel, the small bar at the part and the right-click menu have them.
- **A closed chat keeps a half-written message.**
- The post is hidden until its fonts are there, at most 4 seconds.
- A slider that disappears while it is held no longer loses its change.
- A drawing without a frame of its own (`viewBox`) can be scaled too.
- `sync-assets` says which fonts it could not get and no longer stops with an error. Test runs copy the fonts of this folder and need no download.

### Known and left as it is

- An infographic block as a whole has no handles: it takes the room it is given, as before. Its items are edited as before.
- For 0.6 seconds after the last arrow key the toolbar still says "Saved" while the move is open. Export, chat and closing the page finish it first.
- `pages.spec` (reordering the pages of an old carousel by dragging) failed once when the computer was very busy, and passed 6 of 6 alone. That code was not changed in 2a.

## Good to know

- Not taken over yet, for 2b: the carousel's `whole.ts`, `reading.ts`, `add-panels.tsx`, `look-panels.tsx`, `hard-to-read.tsx`. `editor/add.ts` and `editor/decorate.ts` already have the functions for adding text, shapes, icons, emoji and decorations, without a panel.
- `editor/store.ts` must not import `state/projectStore.ts`: the project store listens to the editor.
- `editor/ui.ts` resets the settings view when nothing is selected.
- The checks run after every redraw, through `useLive.drawn`, not while a part is held.
- Names in the code such as `slides.ts` and `data-slide` come from the carousel editor and stay, so that fixes can be copied over.
- Browser tests on slot 0 use ports 8788 and 5174, the same as the app started for the owner. Use slot 1 or 2 while it runs.
- To show the owner: start both programs with the commands in `handover-design-tools.md`. The start page has the test post "Bookshelf".
