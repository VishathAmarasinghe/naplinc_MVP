# Wireframe HTML/CSS reference (strategy phase only)

Output **fragment HTML** (no `<html>`, `<head>`, `<body>`) plus a `<style>` block in the `css` field.
The fragment mounts inside a fixed-size canvas root (`#rnd-canvas`).

**Goal:** Sketch **page division** — columns, nested grids, unequal zones — not a vertical stack of identical full-width bars.

## Required root

```html
<div class="wireframe-root">
  <div class="block header-block">...</div>
  <div class="wireframe-main">
    <!-- zone rows: grids, splits, nested cells -->
  </div>
  <div class="block footer-block">...</div>
</div>
```

## Required CSS (fill 100% canvas — no empty bottom gap)

```css
.wireframe-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 100%;
  gap: 12px;
  padding: 16px;
  box-sizing: border-box;
  font-family: system-ui, sans-serif;
  color: #000;
}
.wireframe-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}
.block {
  background: #e0e0e0;
  border: 1px solid #767676;
  border-radius: 2px;
  padding: 12px;
  box-sizing: border-box;
}
.block-filled { text-align: left; }
.block h1 { font-size: 1.25rem; margin: 0 0 4px; font-weight: 600; }
.block h2 { font-size: 1rem; margin: 0 0 6px; font-weight: 600; }
.block h3 { font-size: 0.85rem; margin: 8px 0 4px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.02em; }
.block p { margin: 0 0 8px; font-size: 0.9rem; }
.block ul { margin: 0; padding-left: 1.2em; font-size: 0.85rem; color: #333; }
.block li { margin-bottom: 2px; }

/* Column grids */
.grid-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; min-height: 0; }
.grid-three { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; min-height: 0; }
.grid-four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; min-height: 0; }

/* Nested metric grid inside a column cell */
.metric-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.metric-cell { background: #d0d0d0; border: 1px solid #767676; padding: 8px; font-size: 0.8rem; min-height: 48px; }

/* Unequal vertical zones */
.zone-top-split { flex: 0.4; min-height: 0; }
.zone-body-grid { flex: 1; min-height: 0; }
.row-flex { flex: 1; min-height: 0; }
.row-compact { flex: 0 0 auto; }

.header-block, .footer-block {
  flex-shrink: 0;
  min-height: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}
```

## Layout patterns (sections[] layout → HTML)

| layout | HTML pattern |
|--------|----------------|
| `heading` | `.header-block` with `<h1>` + optional `<p>` subtitle |
| `full_width` | `.block.row-flex` or `.row-compact` — use **sparingly** (checklist, one explainer strip) |
| `two_column` | `.grid-two` with two `.block.block-filled` — comparison, contrast pair, top split |
| `three_column` | `.grid-three` — workstreams, 3-up cards, phase triptych |
| `footer` | `.footer-block` with CTA text |

**Rules:**
- Use `columns[]` in sections data for every `two_column` / `three_column`
- Nest `.metric-grid` inside column cells for KPI blocks
- Nest `.grid-two` inside a column for strengths vs risks split
- Use `.zone-top-split` + `.zone-body-grid` for hybrid layouts (concept top + catalog bottom)
- Populate every cell with real bullets from `sections[]` — no empty boxes

## Example A — Parallel comparison (AEO vs GEO style)

```html
<div class="wireframe-root">
  <div class="block header-block">
    <h1>AEO vs GEO</h1>
    <p>Why you need both for AI search visibility</p>
  </div>
  <div class="wireframe-main">
    <div class="grid-two row-flex">
      <div class="block block-filled">
        <h2>AEO</h2>
        <h3>What it is</h3>
        <ul><li>Optimizing for direct answers in search/AI</li></ul>
        <h3>How it works</h3>
        <ul><li>Structured content, FAQ schema, answer boxes</li></ul>
        <h3>Key metrics</h3>
        <div class="metric-grid">
          <div class="metric-cell">Answer Win Rate</div>
          <div class="metric-cell">Featured Snippet %</div>
          <div class="metric-cell">CTR from answers</div>
          <div class="metric-cell">Query coverage</div>
        </div>
      </div>
      <div class="block block-filled">
        <h2>GEO</h2>
        <h3>What it is</h3>
        <ul><li>Optimizing for generative AI citations</li></ul>
        <h3>How it works</h3>
        <ul><li>Authority signals, Reddit/Quora presence, brand mentions</li></ul>
        <h3>Key metrics</h3>
        <div class="metric-grid">
          <div class="metric-cell">Citation Rate</div>
          <div class="metric-cell">Brand mention freq</div>
          <div class="metric-cell">AI referral traffic</div>
          <div class="metric-cell">Source attribution</div>
        </div>
      </div>
    </div>
    <div class="block row-compact">
      <h2>Questions to ask yourself</h2>
      <ul><li>Are we winning answer boxes?</li><li>Are LLMs citing our brand?</li></ul>
    </div>
  </div>
  <div class="block footer-block"><h3>Watch the masterclass →</h3></div>
</div>
```

## Example B — Hybrid top split + catalog grid (Claude Skills style)

```html
<div class="wireframe-root">
  <div class="block header-block">
    <h1>Claude Skills Every Founder Needs</h1>
    <p>The founder operating system in 4 workstreams</p>
  </div>
  <div class="wireframe-main">
    <div class="grid-two zone-top-split">
      <div class="block block-filled">
        <h2>What is a skill</h2>
        <h3>Without skills</h3>
        <ul><li>Start from zero every prompt</li></ul>
        <h3>With skills</h3>
        <ul><li>Context auto-loads on trigger</li></ul>
      </div>
      <div class="block block-filled">
        <h2>How to set up</h2>
        <ul>
          <li>1. Open Settings → Skills</li>
          <li>2. Create skill.md file</li>
          <li>3. Define trigger phrases</li>
          <li>4. Test and iterate</li>
        </ul>
      </div>
    </div>
    <div class="grid-four zone-body-grid">
      <div class="block block-filled">
        <h3>Content & Brand</h3>
        <ul><li>linkedin-writer.md (30→3 min)</li><li>newsletter-drafter</li><li>x-article</li></ul>
      </div>
      <div class="block block-filled">
        <h3>Sales & Outbound</h3>
        <ul><li>cold-outbound</li><li>follow-up</li><li>partnership-pitch</li></ul>
      </div>
      <div class="block block-filled">
        <h3>Operations</h3>
        <ul><li>weekly-review</li><li>hire-brief</li><li>team-1on1-prep</li></ul>
      </div>
      <div class="block block-filled">
        <h3>Strategy</h3>
        <ul><li>investor-update</li><li>company-analysis</li><li>deal-memo</li></ul>
      </div>
    </div>
  </div>
  <div class="block footer-block"><h3>Build your first skill today →</h3></div>
</div>
```

## Example C — Phase grid (NOT one row per phase)

```html
<div class="wireframe-root">
  <div class="block header-block"><h1>SDLC at a Glance</h1></div>
  <div class="wireframe-main">
    <div class="grid-three row-flex">
      <div class="block block-filled"><h3>1. Planning</h3><ul><li>Scope, stakeholders, timeline</li></ul></div>
      <div class="block block-filled"><h3>2. Design</h3><ul><li>Architecture, UI mockups</li></ul></div>
      <div class="block block-filled"><h3>3. Development</h3><ul><li>Code, reviews, CI</li></ul></div>
      <div class="block block-filled"><h3>4. Testing</h3><ul><li>QA, bug fixes</li></ul></div>
      <div class="block block-filled"><h3>5. Deployment</h3><ul><li>Release, monitoring</li></ul></div>
      <div class="block block-filled"><h3>6. Maintenance</h3><ul><li>Support, enhancements</li></ul></div>
    </div>
    <div class="grid-two row-compact">
      <div class="block block-filled"><h3>Key advantages</h3><ul><li>Predictability</li><li>Quality gates</li></ul></div>
      <div class="block block-filled"><h3>Takeaway</h3><ul><li>Structured delivery reduces risk</li></ul></div>
    </div>
  </div>
  <div class="block footer-block"><h3>Apply SDLC to your next project</h3></div>
</div>
```

## Anti-patterns (reject these HTML structures)

- 6+ sequential `.block.row-flex` siblings with identical structure
- Only `<ul>` lists with no `.grid-two` / `.grid-three` anywhere
- Comparison content as full-width A section then full-width B section (must be side-by-side)
- Large empty gray boxes without labels

## Visual style

Gray wireframe only. No brand colors, images, icons, or final typography.
