# The template index (Qdrant)

Change `status` in a template's `info.json`, and the template enters or leaves the search index by itself.

| `status` | What happens |
| --- | --- |
| `draft` | Not in the index. It may be unfinished or fail its checks. |
| `ready_to_publish` | Checked, embedded and put in the index. Later edits are noticed and indexed by themselves. |
| `reindex` | Indexed again from scratch, even if nothing changed. The sync then sets it back to `ready_to_publish`. |
| `removed` | Taken out of the index. The files and the id stay, so it can come back. |

A published template that fails a check leaves the index until it is fixed.

## See it

- **Dashboard:** http://localhost:6333/dashboard → Collections → `carousel_templates`. Points shows each template with its texts and tags.
- **This server:** `GET /api/templates` lists every template with its status, problems and the last sync.
- **In `info.json`:** the sync writes `index.state` (`indexed`, `not_indexed`, `failed`), `index.syncedAt` and any problems. Do not edit `index` by hand.

## Run it

`npm run qdrant` starts Qdrant in Docker. The sync then runs when the server starts and one second after a file in `templates/` is saved. When Qdrant or OpenAI fails, it tries again after 5 s, 15 s, 1 min, then every 5 min.

| Command | What it does |
| --- | --- |
| `npm run templates:sync` | Sync now, without the server |
| `npm run templates:sync -- --dry-run` | Only list what would change |
| `npm run templates` | Check every template and draw its previews; the index is not touched |

## Settings (`.env`)

| Setting | Default |
| --- | --- |
| `TEMPLATE_CATALOG` | `./templates/catalog.json`; the template folders are beside it |
| `EMBEDDING_MODEL` | `text-embedding-3-small`; another model embeds everything again |
| `OPENAI_API_KEY`, or `OPENAI_ENV_FILE` | The key, or another project's env file to take only that key from |
| `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION` | `http://127.0.0.1:6333`, none, `carousel_templates` |
| `TEMPLATE_WATCH` | On; off when `NODE_ENV=production` |

## How it works

`info.json` → checks → `catalog.json` (built, never edited) → compared with Qdrant → only the difference is changed. Comparing, instead of reacting to edits, also repairs what was missed while Qdrant or the server was off.

- **Id:** a UUID in `info.json`, made by the build when missing. It is also the entry's id in Qdrant, so a template can never be in there twice. The folder name (`slug`) is only for people and may change. A copied folder has the original's id: delete the `id` line in the copy and it gets its own.
- **What is stored:** four vectors (`fits`, `style`, `useCases`, `feel`) and the fields the search filters on. The HTML stays in the files.
- **What costs money:** embeddings, only when the search texts or the model change, or on `reindex`. Other changes only update the fields.
- **Safety:** without a single readable template, the sync stops and deletes nothing. A collection that is not this index is never touched. Qdrant holds nothing that cannot be rebuilt from the files.

## Search

`POST /api/templates/search`, or `find()` in code:

```json
{
  "fits": "Several tips in order, each with a short explanation",
  "style": "Minimal line drawings, lots of space",
  "useCases": "Career advice for new managers",
  "feel": "Calm and encouraging",
  "needs": { "contentShape": "steps", "slides": 6, "hasPhoto": false },
  "colors": { "useBrand": false, "family": ["beige"] }
}
```

Templates that cannot meet `needs` are left out. The rest are scored 40% `fits`, 30% `style`, 15% `useCases`, 15% `feel`, plus 0.03 for a matching colour; the best 3 come back. If the index cannot be asked, every template that can work comes back with `ranked: false`.

The weights are first guesses, to be measured once there are several templates.
