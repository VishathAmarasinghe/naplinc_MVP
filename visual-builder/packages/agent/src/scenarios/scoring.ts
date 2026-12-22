import { createHash } from 'node:crypto';
import { z } from 'zod';
import { COMPOSITION_FAMILIES, COMPOSITION_FAMILY_NOTES, type RunMetrics } from '@vb/schema';
import { batchStats, percentile, type BatchReport } from './report.ts';

/**
 * Blind scoring (vb4 PLAN P0.2). A sheet shows every concept's render in a shuffled order under a random id, with no
 * label, run, prompt version or status; key.json (never loaded by the page) maps the ids back. The scorer's answers
 * come back as scores.json; the score report joins them with the batch reports.
 */

export const QUALITY_LABELS = ['broken', 'weak', 'fine but generic', 'good', 'would post proudly'] as const;

export const ScoreKeySchema = z.object({
  version: z.literal(1), sheetId: z.string(), seed: z.number().int(), createdAt: z.string(),
  reports: z.array(z.object({ label: z.string(), dir: z.string() }).strict()),
  items: z.record(z.object({
    label: z.string(), key: z.string(), scenarioId: z.string(), runId: z.string(), projectId: z.string(), conceptId: z.string(),
  }).strict()),
}).strict();
export type ScoreKey = z.infer<typeof ScoreKeySchema>;

export const ScoreSchema = z.object({
  quality: z.number().int().min(1).max(5).nullable(),
  postable: z.boolean().nullable(),
  family: z.enum(COMPOSITION_FAMILIES).nullable(),
  note: z.string(),
}).strict();
export const ScoresFileSchema = z.object({ version: z.literal(1), sheetId: z.string(), savedAt: z.string(), scores: z.record(ScoreSchema) }).strict();
export type ScoresFile = z.infer<typeof ScoresFileSchema>;

/** One card of the sheet: what the scorer may see. */
export type SheetItem = { id: string; platform: string; format: string; input: string; pages: string[] };
export type Sheet = { sheetId: string; createdAt: string; items: SheetItem[]; key: ScoreKey; copies: { from: string; to: string }[] };

/** mulberry32: a small seeded generator, so a sheet's order can be rebuilt from its seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a sheet from one or more batch reports: every concept with renders, under a random id, shuffled. Two reports
 * with the same label are told apart by their folder name. `copies` lists the renders to copy (from the report folder
 * to sheet-renders/<id>-p<n>.png, so file names do not give the scenario away).
 */
export function buildSheet(reports: { dir: string; report: BatchReport }[], opts: { seed: number; createdAt: string }): Sheet {
  const labels = reports.map(({ dir, report }) => {
    const same = reports.filter((r) => r.report.label === report.label).length > 1;
    return same ? `${report.label} (${dir.split(/[\\/]/).filter(Boolean).at(-1)})` : report.label || dir.split(/[\\/]/).filter(Boolean).at(-1)!;
  });
  const sheetId = createHash('sha256').update(`${opts.seed}|${opts.createdAt}|${reports.map((r) => r.dir).join('|')}`).digest('hex').slice(0, 12);
  const used = new Set<string>();
  const idFor = (s: string) => {
    for (let n = 0; ; n++) {
      const id = createHash('sha256').update(`${sheetId}|${s}|${n}`).digest('hex').slice(0, 5);
      if (!used.has(id)) { used.add(id); return id; }
    }
  };
  const items: SheetItem[] = [];
  const key: ScoreKey = { version: 1, sheetId, seed: opts.seed, createdAt: opts.createdAt, reports: reports.map((r, i) => ({ label: labels[i]!, dir: r.dir })), items: {} };
  const copies: Sheet['copies'] = [];
  reports.forEach(({ dir, report }, ri) => {
    for (const sc of report.scenarios) {
      for (const c of sc.concepts) {
        if (!c.renders.length) continue;
        const id = idFor(`${labels[ri]}|${c.key}`);
        const pages = c.renders.map((r, i) => {
          const to = `sheet-renders/${id}-p${i + 1}.png`;
          copies.push({ from: `${dir}/${r}`, to });
          return to;
        });
        items.push({ id, platform: sc.platform, format: sc.format === 'carousel' ? `carousel, ${c.pages} pages` : 'single post', input: sc.input, pages });
        key.items[id] = { label: labels[ri]!, key: c.key, scenarioId: sc.id, runId: c.runId, projectId: c.projectId, conceptId: c.conceptId };
      }
    }
  });
  const rand = rng(opts.seed);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return { sheetId, createdAt: opts.createdAt, items, key, copies };
}

/** The picture types a sample may be, as browsers show them. */
export const SAMPLE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;
/** Where a sample's score is kept in the key: the label, and its file name in place of a scenario. */
export const SAMPLES_LABEL = 'samples';

/**
 * A calibration sheet from plain pictures (plan D2: the owner's chosen posts, scored before the test): the same page, key
 * and scores as a run's sheet, so score-report works unchanged. Each sample stands as its own "scenario" under its file
 * name without the extension (T1, T2…), so the report lists every sample's score.
 */
export function buildSampleSheet(files: string[], opts: { seed: number; createdAt: string; dir: string }): Sheet {
  const sheetId = createHash('sha256').update(`${opts.seed}|${opts.createdAt}|samples|${files.join('|')}`).digest('hex').slice(0, 12);
  const used = new Set<string>();
  const idFor = (s: string) => {
    for (let n = 0; ; n++) {
      const id = createHash('sha256').update(`${sheetId}|${s}|${n}`).digest('hex').slice(0, 5);
      if (!used.has(id)) { used.add(id); return id; }
    }
  };
  const key: ScoreKey = { version: 1, sheetId, seed: opts.seed, createdAt: opts.createdAt, reports: [{ label: SAMPLES_LABEL, dir: opts.dir }], items: {} };
  const items: SheetItem[] = [];
  const copies: Sheet['copies'] = [];
  for (const file of files) {
    const name = file.split(/[\\/]/).at(-1)!;
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const id = idFor(name);
    // The extension stays: a GIF or a WebP is shown as what it is.
    const to = `sheet-renders/${id}-p1${dot > 0 ? name.slice(dot).toLowerCase() : ''}`;
    copies.push({ from: file, to });
    items.push({ id, platform: 'sample', format: 'single post', input: '', pages: [to] });
    key.items[id] = { label: SAMPLES_LABEL, key: name, scenarioId: stem, runId: 'sample', projectId: '', conceptId: stem };
  }
  const rand = rng(opts.seed);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return { sheetId, createdAt: opts.createdAt, items, key, copies };
}

/** JSON safe inside a <script> element. */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The static sheet page: scores autosave in the browser and download as scores.json. */
export function sheetHtml(sheet: Pick<Sheet, 'sheetId' | 'createdAt' | 'items'>): string {
  const data = {
    sheetId: sheet.sheetId, items: sheet.items, quality: QUALITY_LABELS,
    families: COMPOSITION_FAMILIES.map((f) => ({ id: f, note: COMPOSITION_FAMILY_NOTES[f] })),
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blind score sheet · ${sheet.items.length} concepts</title>
<style>${SHEET_CSS}</style>
</head>
<body>
<header class="bar">
  <div class="bar-main">
    <strong>Blind score sheet</strong>
    <span id="progress" class="progress" aria-live="polite"></span>
    <div class="meter" aria-hidden="true"><div id="meter-fill"></div></div>
  </div>
  <div class="bar-actions">
    <label class="toggle"><input type="checkbox" id="unscored"> Unscored only</label>
    <button type="button" id="load">Load scores…</button>
    <input type="file" id="load-file" accept="application/json,.json" hidden>
    <button type="button" id="download" class="primary">Download scores.json</button>
  </div>
</header>
<section class="intro">
  <p><b>Quality</b> ${QUALITY_LABELS.map((l, i) => `<span class="pill">${i + 1} ${l}</span>`).join(' ')}</p>
  <p class="keys">Keys on the selected card: <kbd>1</kbd>–<kbd>5</kbd> quality · <kbd>y</kbd>/<kbd>n</kbd> would post · <kbd>f</kbd> family · <kbd>j</kbd>/<kbd>k</kbd> next/previous · <kbd>o</kbd> enlarge. Scores save in this browser as you go; download them when done and put scores.json beside this page.</p>
  <details class="legend"><summary>Composition families</summary><dl>${COMPOSITION_FAMILIES.map((f) => `<dt>${f}</dt><dd>${COMPOSITION_FAMILY_NOTES[f]}</dd>`).join('')}</dl></details>
</section>
<main id="cards"></main>
<div id="lightbox" class="lightbox" hidden><button type="button" class="lb-close" aria-label="Close">×</button><img alt=""><span class="lb-count"></span></div>
<script type="application/json" id="sheet-data">${scriptJson(data)}</script>
<script>${SHEET_JS}</script>
</body>
</html>
`;
}

const SHEET_CSS = `
:root{--ink:#1d1d1f;--muted:#6e6e73;--line:#e3e3e8;--bg:#f5f5f7;--card:#fff;--accent:#2f5bea;--ok:#1a7f4b;--no:#b42318}
*{box-sizing:border-box}
body{margin:0;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
.bar{position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:16px;padding:10px 24px;background:rgba(255,255,255,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.bar-main{display:flex;align-items:center;gap:14px;min-width:0}
.progress{color:var(--muted);font-variant-numeric:tabular-nums}
.meter{width:160px;height:6px;border-radius:3px;background:var(--line);overflow:hidden}
#meter-fill{height:100%;width:0;background:var(--ok);transition:width .2s}
.bar-actions{display:flex;align-items:center;gap:10px}
button{font:inherit;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 12px;cursor:pointer}
button:hover{border-color:#c7c7cc}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.toggle{display:flex;gap:6px;align-items:center;color:var(--muted)}
.intro{max-width:1640px;margin:16px auto 0;padding:0 24px;color:var(--muted)}
.intro p{margin:6px 0}
.pill{display:inline-block;padding:1px 8px;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);margin:2px 2px 2px 0}
kbd{font:12px ui-monospace,Menlo,monospace;border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 5px;background:#fff;color:var(--ink)}
.legend dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:8px 0 0}
.legend dt{font-weight:600;color:var(--ink)}
.legend dd{margin:0}
main{max-width:1640px;margin:0 auto;padding:16px 24px 80px;display:flex;flex-direction:column;gap:18px}
.card{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:20px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;outline:none;scroll-margin-top:72px}
.card.active{border-color:var(--accent);box-shadow:0 0 0 3px rgba(47,91,234,.15)}
.card.started{border-left:4px solid #e0a100}
.card.complete{border-left:4px solid var(--ok)}
body.only-unscored .card.complete{display:none}
.pages{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}
.pages img{height:520px;aspect-ratio:1080/1350;object-fit:contain;border-radius:6px;border:1px solid var(--line);cursor:zoom-in;flex:none;background:#eee}
.form{display:flex;flex-direction:column;gap:12px}
.meta{display:flex;align-items:center;gap:8px;color:var(--muted)}
.num{font-weight:700;color:var(--ink)}
.chip{padding:1px 8px;border-radius:999px;background:var(--bg)}
.done{margin-left:auto;color:var(--ok);font-weight:600;visibility:hidden}
.card.complete .done{visibility:visible}
.input{white-space:pre-wrap;font-size:13px;color:var(--muted);max-height:220px;overflow:auto;margin:6px 0 0}
.field-label{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);margin-bottom:4px}
.seg{display:flex;gap:6px}
.seg button{flex:1;padding:8px 0}
.seg button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff}
.seg .yes[aria-pressed="true"]{background:var(--ok);border-color:var(--ok)}
.seg .no[aria-pressed="true"]{background:var(--no);border-color:var(--no)}
.qlabel{font-size:12px;color:var(--muted);min-height:1.2em;margin-top:4px}
select,textarea{font:inherit;width:100%;border:1px solid var(--line);border-radius:8px;padding:7px 9px;background:#fff}
textarea{min-height:64px;resize:vertical}
.family-note{font-size:12px;color:var(--muted);margin-top:4px;min-height:1.2em}
.lightbox{position:fixed;inset:0;z-index:10;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center}
.lightbox[hidden]{display:none}
.lightbox img{max-width:94vw;max-height:94vh;border-radius:6px}
.lb-close{position:absolute;top:14px;right:18px;font-size:28px;line-height:1;background:none;border:none;color:#fff}
.lb-count{position:absolute;bottom:14px;color:#ddd}
@media (max-width:900px){.card{grid-template-columns:1fr}.pages img{height:360px}}
`;

// Browser code: plain ES2019, no template literals (this file embeds it in one).
const SHEET_JS = `
(function () {
  var DATA = JSON.parse(document.getElementById('sheet-data').textContent);
  var STORE = 'vb-score-' + DATA.sheetId;
  var ids = DATA.items.map(function (i) { return i.id; });
  var state = {};
  var active = null;
  var lb = { item: null, page: 0 };

  function blank() { return { quality: null, postable: null, family: null, note: '' }; }
  function get(id) { if (!state[id]) state[id] = blank(); return state[id]; }
  function complete(s) { return !!s && s.quality !== null && s.postable !== null && s.family !== null; }
  function started_(s) { return !!s && (s.quality !== null || s.postable !== null || s.family !== null); }
  function read() {
    try { var s = JSON.parse(localStorage.getItem(STORE) || '{}'); return s && s.scores ? s.scores : {}; } catch (e) { return {}; }
  }
  function clean(v) {
    var s = blank();
    if (v && typeof v === 'object') {
      if (typeof v.quality === 'number' && v.quality >= 1 && v.quality <= 5) s.quality = Math.round(v.quality);
      if (typeof v.postable === 'boolean') s.postable = v.postable;
      if (DATA.families.some(function (f) { return f.id === v.family; })) s.family = v.family;
      if (typeof v.note === 'string') s.note = v.note;
    }
    return s;
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ scores: state })); } catch (e) { /* private mode: keep in memory */ }
    progress();
  }
  function toJson() {
    var scores = {};
    ids.forEach(function (id) { scores[id] = clean(state[id]); });
    return { version: 1, sheetId: DATA.sheetId, savedAt: new Date().toISOString(), scores: scores };
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function progress() {
    var done = ids.filter(function (id) { return complete(state[id]); }).length;
    var started = ids.filter(function (id) { return started_(state[id]) && !complete(state[id]); }).length;
    document.getElementById('progress').textContent = done + ' of ' + ids.length + ' scored' + (started ? ' · ' + started + ' need a family or answer' : '');
    document.getElementById('meter-fill').style.width = (ids.length ? (100 * done / ids.length) : 0) + '%';
  }

  function card(item, n) {
    var pages = el('div', { class: 'pages' }, item.pages.map(function (src, i) {
      return el('img', { src: src, alt: 'Page ' + (i + 1), loading: 'lazy', 'data-page': String(i) });
    }));
    var quality = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quality' }, [1, 2, 3, 4, 5].map(function (q) {
      return el('button', { type: 'button', 'data-q': String(q), title: q + ' ' + DATA.quality[q - 1], 'aria-pressed': 'false', text: String(q) });
    }));
    var post = el('div', { class: 'seg', role: 'group', 'aria-label': 'Would post as is' }, [
      el('button', { type: 'button', class: 'yes', 'data-p': 'yes', 'aria-pressed': 'false', text: 'Yes' }),
      el('button', { type: 'button', class: 'no', 'data-p': 'no', 'aria-pressed': 'false', text: 'No' }),
    ]);
    var family = el('select', { 'data-f': '1', 'aria-label': 'Composition family' }, [el('option', { value: '', text: 'Choose a family…' })].concat(
      DATA.families.map(function (f) { return el('option', { value: f.id, title: f.note, text: f.id }); })));
    var note = el('textarea', { 'data-n': '1', placeholder: 'Note (optional): what would you change?', 'aria-label': 'Note' });
    var form = el('div', { class: 'form' }, [
      el('div', { class: 'meta' }, [el('span', { class: 'num', text: '#' + n }), el('span', { class: 'chip', text: item.platform + ' · ' + item.format }), el('span', { class: 'done', text: 'Scored' })]),
      item.input ? el('details', {}, [el('summary', { text: 'Input' }), el('p', { class: 'input', text: item.input })]) : null,
      el('div', {}, [el('div', { class: 'field-label', text: 'Quality' }), quality, el('div', { class: 'qlabel' })]),
      el('div', {}, [el('div', { class: 'field-label', text: 'Would post as is' }), post]),
      el('div', {}, [el('div', { class: 'field-label', text: 'Composition family' }), family, el('div', { class: 'family-note' })]),
      el('div', {}, [el('div', { class: 'field-label', text: 'Note' }), note]),
    ]);
    return el('article', { class: 'card', id: 'c-' + item.id, 'data-id': item.id, tabindex: '0' }, [pages, form]);
  }

  function paint(node) {
    var id = node.getAttribute('data-id');
    var s = get(id);
    node.querySelectorAll('[data-q]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-q')) === s.quality)); });
    node.querySelectorAll('[data-p]').forEach(function (b) { b.setAttribute('aria-pressed', String(s.postable === (b.getAttribute('data-p') === 'yes'))); });
    node.querySelector('.qlabel').textContent = s.quality ? DATA.quality[s.quality - 1] : '';
    var sel = node.querySelector('[data-f]');
    sel.value = s.family || '';
    var fam = DATA.families.filter(function (f) { return f.id === s.family; })[0];
    node.querySelector('.family-note').textContent = fam ? fam.note : '';
    var ta = node.querySelector('[data-n]');
    if (document.activeElement !== ta) ta.value = s.note;
    node.classList.toggle('complete', complete(s));
    node.classList.toggle('started', started_(s) && !complete(s));
  }
  function setActive(node, scroll) {
    if (active) active.classList.remove('active');
    active = node;
    if (!node) return;
    node.classList.add('active');
    if (scroll) node.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function cards() { return Array.prototype.slice.call(document.querySelectorAll('.card')).filter(function (c) { return c.offsetParent !== null || !document.body.classList.contains('only-unscored'); }); }
  function move(step) {
    var list = cards();
    if (!list.length) return;
    var i = active ? list.indexOf(active) : -1;
    setActive(list[Math.max(0, Math.min(list.length - 1, i + step))], true);
  }
  function update(node, change) {
    change(get(node.getAttribute('data-id')));
    paint(node);
    save();
  }

  function openLightbox(item, page) {
    lb.item = item; lb.page = page;
    var box = document.getElementById('lightbox');
    box.querySelector('img').src = item.pages[page];
    box.querySelector('.lb-count').textContent = item.pages.length > 1 ? (page + 1) + ' / ' + item.pages.length : '';
    box.hidden = false;
  }
  function closeLightbox() { document.getElementById('lightbox').hidden = true; lb.item = null; }

  var root = document.getElementById('cards');
  state = {};
  var saved = read();
  ids.forEach(function (id) { if (saved[id]) state[id] = clean(saved[id]); });
  DATA.items.forEach(function (item, i) { var c = card(item, i + 1); root.appendChild(c); paint(c); });
  progress();

  root.addEventListener('click', function (e) {
    var node = e.target.closest('.card');
    if (!node) return;
    setActive(node, false);
    var q = e.target.closest('[data-q]');
    var p = e.target.closest('[data-p]');
    var img = e.target.closest('img[data-page]');
    if (q) update(node, function (s) { s.quality = Number(q.getAttribute('data-q')); });
    else if (p) update(node, function (s) { s.postable = p.getAttribute('data-p') === 'yes'; });
    else if (img) openLightbox(DATA.items.filter(function (it) { return it.id === node.getAttribute('data-id'); })[0], Number(img.getAttribute('data-page')));
  });
  root.addEventListener('change', function (e) {
    if (!e.target.matches('[data-f]')) return;
    update(e.target.closest('.card'), function (s) { s.family = e.target.value || null; });
  });
  root.addEventListener('input', function (e) {
    if (!e.target.matches('[data-n]')) return;
    update(e.target.closest('.card'), function (s) { s.note = e.target.value; });
  });
  root.addEventListener('focusin', function (e) { var node = e.target.closest('.card'); if (node && node !== active) setActive(node, false); });

  document.addEventListener('keydown', function (e) {
    if (!document.getElementById('lightbox').hidden) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight' && lb.item) openLightbox(lb.item, Math.min(lb.item.pages.length - 1, lb.page + 1));
      else if (e.key === 'ArrowLeft' && lb.item) openLightbox(lb.item, Math.max(0, lb.page - 1));
      return;
    }
    var t = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT')) { if (e.key === 'Escape') t.blur(); return; }
    if (e.key === 'j') { move(1); e.preventDefault(); return; }
    if (e.key === 'k') { move(-1); e.preventDefault(); return; }
    if (!active) return;
    if (/^[1-5]$/.test(e.key)) update(active, function (s) { s.quality = Number(e.key); });
    else if (e.key === 'y' || e.key === 'n') update(active, function (s) { s.postable = e.key === 'y'; });
    else if (e.key === 'f') { active.querySelector('[data-f]').focus(); e.preventDefault(); }
    else if (e.key === 'o') openLightbox(DATA.items.filter(function (it) { return it.id === active.getAttribute('data-id'); })[0], 0);
  });

  var box = document.getElementById('lightbox');
  box.addEventListener('click', function (e) { if (e.target === box || e.target.classList.contains('lb-close')) closeLightbox(); });

  document.getElementById('unscored').addEventListener('change', function (e) { document.body.classList.toggle('only-unscored', e.target.checked); });
  document.getElementById('download').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(toJson(), null, 2)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'scores.json' });
    document.body.appendChild(a); a.click(); a.remove();
  });
  document.getElementById('load').addEventListener('click', function () { document.getElementById('load-file').click(); });
  document.getElementById('load-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var f = JSON.parse(text);
      if (!f || f.sheetId !== DATA.sheetId) { alert('These scores belong to another sheet.'); return; }
      ids.forEach(function (id) { if (f.scores && f.scores[id]) state[id] = clean(f.scores[id]); });
      document.querySelectorAll('.card').forEach(paint);
      save();
    });
  });

  window.scoreSheet = { toJson: toJson };
})();
`;

/** What the score report says per label. */
export type LabelScores = {
  label: string;
  concepts: number; scored: number;
  averageQuality: number | null;
  /** Share of concepts answered "would post as is" yes, of those answered. */
  postableShare: number | null;
  inputs: number; inputsWithPostable: number;
  /** Average over runs of the different families among the run's concepts. */
  familiesPerRun: number | null;
  firstConcept: { p50: number | null; p90: number | null };
  allConcepts: { p50: number | null; p90: number | null };
  costPerRun: { p50: number | null; p90: number | null };
  timeouts: number;
  /** Generated pictures and what the image model cost (vb4 P3.3). */
  images: { made: number; failed: number; usd: number };
  byScenario: { scenarioId: string; concepts: number; averageQuality: number | null; postable: number; families: string[] }[];
};

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 100) / 100 : null);

/** Joins a sheet's key and scores with the batch reports (by label), for one summary per label. */
export function scoreSummary(key: ScoreKey, scores: ScoresFile, reports: Record<string, BatchReport>): LabelScores[] {
  return key.reports.map(({ label }) => {
    const entries = Object.entries(key.items).filter(([, k]) => k.label === label).map(([id, k]) => ({ ...k, s: scores.scores[id] ?? null }));
    const report = reports[label];
    const st = report ? batchStats(report) : null;
    const quality = entries.flatMap((e) => (e.s?.quality ? [e.s.quality] : []));
    const answered = entries.filter((e) => e.s && e.s.postable !== null);
    const scenarioIds = [...new Set(entries.map((e) => e.scenarioId))];
    const runs = [...new Set(entries.map((e) => `${e.scenarioId}|${e.runId}`))];
    const families = runs.map((r) => new Set(entries.filter((e) => `${e.scenarioId}|${e.runId}` === r && e.s?.family).map((e) => e.s!.family)).size).filter((n) => n > 0);
    const metrics = report ? report.scenarios.flatMap((s) => s.runs.map((r) => r.metrics)).filter((m): m is RunMetrics => !!m) : [];
    return {
      label, concepts: entries.length, scored: entries.filter((e) => e.s?.quality).length,
      averageQuality: mean(quality),
      postableShare: answered.length ? answered.filter((e) => e.s!.postable).length / answered.length : null,
      inputs: scenarioIds.length,
      inputsWithPostable: scenarioIds.filter((id) => entries.some((e) => e.scenarioId === id && e.s?.postable === true)).length,
      familiesPerRun: mean(families),
      firstConcept: st?.firstConcept ?? { p50: null, p90: null },
      allConcepts: st?.allConcepts ?? { p50: null, p90: null },
      costPerRun: { p50: percentile(metrics.map((m) => m.costUsd), 50), p90: percentile(metrics.map((m) => m.costUsd), 90) },
      timeouts: st?.timeouts ?? 0,
      images: st?.images ?? { made: 0, failed: 0, usd: 0 },
      byScenario: scenarioIds.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((id) => {
        // in run and concept order: key.items is in the sheet's shuffled order
        const es = entries.filter((e) => e.scenarioId === id).sort((a, b) => a.runId.localeCompare(b.runId, 'en', { numeric: true }) || a.conceptId.localeCompare(b.conceptId, 'en', { numeric: true }));
        return {
          scenarioId: id, concepts: es.length, averageQuality: mean(es.flatMap((e) => (e.s?.quality ? [e.s.quality] : []))),
          postable: es.filter((e) => e.s?.postable === true).length, families: [...new Set(es.flatMap((e) => (e.s?.family ? [e.s.family] : [])))],
        };
      }),
    };
  });
}

/** The v4 targets (PLAN §0.1) a label is held to. */
export const TARGETS = { inputsWithPostableShare: 0.7, averageQuality: 4.0, familiesPerRun: 2.5, firstP50: 45_000, firstP90: 75_000, allP50: 75_000, allP90: 110_000, costPerRun: 0.2 } as const;

const s1 = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);
const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const mark = (ok: boolean | null) => (ok === null ? '' : ok ? ' ✓' : ' ✗');

/** score-report.md: one column per label, the targets beside each row, then a scenario breakdown. */
export function formatScoreReport(rows: LabelScores[]): string {
  const line = (name: string, f: (r: LabelScores) => string, target = '') => `| ${name} | ${rows.map(f).join(' | ')} | ${target} |`;
  const q = (r: LabelScores) => (r.averageQuality === null ? '–' : r.averageQuality.toFixed(2));
  const inputs = (r: LabelScores) => `${r.inputsWithPostable} of ${r.inputs}${mark(r.inputs ? r.inputsWithPostable / r.inputs >= TARGETS.inputsWithPostableShare : null)}`;
  const scenarios = [...new Set(rows.flatMap((r) => r.byScenario.map((b) => b.scenarioId)))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return [
    '# Blind score report',
    '',
    `| Measure | ${rows.map((r) => r.label).join(' | ')} | Target |`,
    `|---|${rows.map(() => '---|').join('')}---|`,
    line('Concepts scored', (r) => `${r.scored} of ${r.concepts}`),
    line('Average quality (1–5)', (r) => `${q(r)}${mark(r.averageQuality === null ? null : r.averageQuality >= TARGETS.averageQuality)}`, '≥ 4.0'),
    line('Would post as is', (r) => pct(r.postableShare)),
    line('Inputs with a postable concept', inputs, '≥ 7 of 10'),
    line('Families per run', (r) => `${r.familiesPerRun === null ? '–' : r.familiesPerRun.toFixed(2)}${mark(r.familiesPerRun === null ? null : r.familiesPerRun >= TARGETS.familiesPerRun)}`, '≥ 2.5'),
    line('First concept p50 / p90', (r) => `${s1(r.firstConcept.p50)} / ${s1(r.firstConcept.p90)}${mark(r.firstConcept.p50 === null ? null : r.firstConcept.p50 <= TARGETS.firstP50 && (r.firstConcept.p90 ?? 0) <= TARGETS.firstP90)}`, '≤ 45 s / 75 s'),
    line('All concepts p50 / p90', (r) => `${s1(r.allConcepts.p50)} / ${s1(r.allConcepts.p90)}${mark(r.allConcepts.p50 === null ? null : r.allConcepts.p50 <= TARGETS.allP50 && (r.allConcepts.p90 ?? 0) <= TARGETS.allP90)}`, '≤ 75 s / 110 s'),
    line('Cost per run p50 / p90', (r) => `${r.costPerRun.p50 === null ? '–' : `$${r.costPerRun.p50.toFixed(4)}`} / ${r.costPerRun.p90 === null ? '–' : `$${r.costPerRun.p90.toFixed(4)}`}${mark(r.costPerRun.p90 === null ? null : r.costPerRun.p90 <= TARGETS.costPerRun)}`, '≤ $0.20'),
    line('Generated images (cost)', (r) => `${r.images.made} ($${r.images.usd.toFixed(4)})`),
    line('Model timeouts', (r) => `${r.timeouts}${mark(r.timeouts === 0)}`, '0'),
    '',
    '## By scenario (average quality · postable concepts · families)',
    '',
    `| Scenario | ${rows.map((r) => r.label).join(' | ')} |`,
    `|---|${rows.map(() => '---|').join('')}`,
    ...scenarios.map((id) => `| ${id} | ${rows.map((r) => {
      const b = r.byScenario.find((x) => x.scenarioId === id);
      return b ? `${b.averageQuality === null ? '–' : b.averageQuality.toFixed(1)} · ${b.postable}/${b.concepts} · ${b.families.join(', ') || '–'}` : '–';
    }).join(' | ')} |`),
    '',
  ].join('\n');
}
