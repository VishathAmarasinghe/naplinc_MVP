# Carousel Maker

The screen for making and editing LinkedIn carousels. It works with the backend in `../carousel_BE`; the plan is in `../carousel_BE/docs/carousel-frontend-plan.md`.

```bash
(cd ../carousel_BE && npm run dev)   # port 5520
npm run dev -- -p 3001               # http://localhost:3001
```

The browser only talks to this app. `/api` and `/files` are passed on to the backend at `CAROUSEL_BE_URL` (default `http://127.0.0.1:5520`).

- `/` your carousels, `/c/<id>` one carousel.
- `lib/carousel`: saving (`saver.ts`), moving (`mover.ts`), stretching (`sizer.ts`), typing (`typing.ts`), selecting (`pick.ts`, `marquee.ts`), helping lines (`snap.ts`), all mouse work on the canvas (`gestures.ts`), copies (`copies.ts`), layers (`layers.ts`), new parts (`add.ts`), keys (`keys.ts`), menus (`menu.ts`).
- Slides are drawn by the backend's own renderer (`@vb/renderer`), so the canvas shows what the export gives.

## Tests

```bash
npm test                              # saving, text runs, helping lines
npm run test:e2e                      # in a real browser, about 5 minutes
npm run test:e2e -- edit projects     # the short part, one or two minutes
npm run test:e2e -- whole             # a slide rebuilt by hand, export = canvas, random edits and undo
```

The browser tests start their own servers (ports 5531 and 3178) with copies of the real carousels in a temporary folder. They cost nothing. `E2E_SEED=<number>` gives other random edits. `E2E_REUSE=1` uses test servers that already run. Do not edit files here while they run: the page reloads and the test fails.
