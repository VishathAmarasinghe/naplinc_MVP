# The template index (Qdrant)

Change `status` in a template's `info.json`, and the template enters or leaves the search index by itself.

| `status` | What happens |
| --- | --- |
| `draft` | Not in the index. It may be unfinished or fail its checks. |
| `ready_to_publish` | Checked, embedded and put in the index. Later edits are noticed and indexed by themselves. |
| `reindex` | Indexed again from scratch. The sync then sets it back to `ready_to_publish`. |
| `removed` | Taken out of the index. The files and the id stay. |

A published template that fails a check leaves the index until it is fixed.

## Run it

It uses the same Qdrant server as the carousel maker (`npm run qdrant` in `carousel_BE`), in a collection of its own, `post_templates`. The sync runs when the server starts, and one second after a file in `templates/` is saved.

| Command | What it does | Cost |
| --- | --- | --- |
| `npm run templates` | Check every template and draw its previews | free |
| `npm run templates:sync -- --dry-run` | List what would change | free |
| `npm run templates:sync` | Sync now, without the server | embeddings of new or changed texts |
| `npm run templates:measure -- --free` | Try the whole chain with word counts instead of embeddings | free |
| `npm run templates:measure` | Measure 30 searches | one small embedding request |

Settings are in `.env.example`. `OPENAI_ENV_FILE` may name another project's env file; the scripts take only the OpenAI key from it.

## Search

`POST /api/templates/search`, or `find()` in code. `GET /api/templates` lists every template and the last sync.

```json
{
  "fits": "Several tips in order, each with a short explanation",
  "style": "Simple icons, lots of space",
  "useCases": "Career advice for new managers",
  "feel": "Calm and encouraging",
  "needs": { "contentShape": "list", "points": 5, "density": "normal", "hasPhoto": false },
  "colors": { "useBrand": false, "family": ["green"] }
}
```

Templates that cannot meet `needs` are left out. The rest are scored 40% `fits`, 30% `style`, 15% `useCases`, 15% `feel`, plus 0.03 for a matching colour. If the index cannot be asked, every template that can work comes back with `ranked: false`.

**Measured on 2026-12-25:** 30 searches, their right answers written down before the first run. First run: a right template came first in 28 and was in the first three in 29; the goal was 27 in the first three. The one miss was an unclear description (`three-numbers-shelf`), which was then rewritten.

## Different from the carousel's index

- One entry per template: a post is one page, so there are no entries for single slides.
- It filters on the number of points and the density instead of the number of slides.
- It refuses a collection that holds anything but post templates. The carousel's index has the same four vectors, and a wrong setting could otherwise delete it.
