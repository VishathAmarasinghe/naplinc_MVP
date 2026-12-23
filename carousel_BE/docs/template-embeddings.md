# Template descriptions for search

*Draft for review, 2026-12-23. The example template is invented, and nothing here has been tested yet.*

**Goal:** the agent describes the design it needs in plain language, and the right templates come back. It searches mainly by content shape and style; use case and colour help, but never decide alone.

## The main idea: four short texts, four embeddings

One long description mixes everything into one blurred vector: a perfect style match can hide that the content doesn't fit. So each template has four texts, embedded separately. The agent's search has the same four parts, and each part is compared with its own kind.

| Text | Question it answers | Starting weight |
| --- | --- | --- |
| `fits` | What shape of content does it carry, and what does it do for the reader? | 40% |
| `style` | What do you see: style words first, then layout, type, shapes, what links the slides? | 30% |
| `useCases` | What kinds of posts and fields is it typically used for? | 15% |
| `feel` | What mood and voice, and for what kind of reader? | 15% |

Colour is **metadata**, not an embedding: when the user's brand colours replace the template's, its colour must not affect the ranking.

## Example `info.json`

A second example, written from a real carousel: `examples/beige-black-minimal-illustrative.info.json`.

The format as built (one `theme` block, limits per slide) is in `docs/templates.md`; the four search texts are the same.

```json
{
  "id": "7c1e4b0a-3f52-4d86-9a17-5be20c94d3f1",
  "status": "draft",
  "name": "Bold Steps",
  "embed": {
    "fits": "Teaches a process in a fixed order, one action per slide. Each step has a short title and one or two sentences of explanation. Works for how-to guides, checklists and routines where the reader moves from a problem to a finished result.",
    "style": "Minimal, bold, illustrative. Oversized step numbers fill the left side, with a heavy headline beside them and small body text below. Flat colour blocks, lots of empty space, simple line drawings. A thick line runs across the slide edges and links each step to the next.",
    "useCases": "Career tips and career goals, onboarding guides, technology how-to documents, productivity routines, product setup guides.",
    "feel": "Direct, confident and energetic, like a coach giving clear instructions. Suits busy professionals who skim and want practical advice they can use today."
  },
  "metadata": {
    "styleTags": ["minimal", "bold", "illustrative"],
    "useCaseTags": ["career", "technology", "productivity"],
    "colors": {
      "family": ["beige", "black", "orange"],
      "mood": "warm, light background, one strong accent",
      "palette": { "bg": "#F3EADB", "ink": "#1E1B18", "accent": "#E4572E" },
      "canRecolor": true
    }
  },
  "filters": {
    "contentShapes": ["steps", "list"],
    "slides": { "min": 5, "max": 9 },
    "needsPhoto": false,
    "layouts": {
      "start":         { "headlineMax": 50, "bodyMax": 80 },
      "middle-step":   { "headlineMax": 40, "bodyMax": 160 },
      "middle-list":   { "headlineMax": 40, "items": [3, 5], "itemMax": 60 },
      "middle-number": { "headlineMax": 60, "bodyMax": 100 },
      "end":           { "headlineMax": 50, "bodyMax": 90 }
    }
  },
  "agentNotes": {
    "avoidWhen": "The points have no order, or a step needs more than two sentences.",
    "keep": "The big numbers and the linking line. They are the identity of this template."
  }
}
```

- `embed`: the only part turned into embeddings.
- `metadata`: fixed tags, for small score boosts, for users to browse by, and for spotting gaps in our set.
- `filters`: exact limits (in characters), checked by code.
- `agentNotes`: read by the agent once the template is in the top 3.

## What the agent sends

```json
{
  "fits": "Five actions in order, each with a short explanation, leading to a result",
  "style": "Minimal and bold, strong numbers, big type, simple illustrations",
  "useCases": "Career advice for new managers",
  "feel": "Practical and confident, for busy managers",
  "needs": { "contentShape": "steps", "slides": 7, "hasPhoto": false },
  "colors": { "useBrand": false, "family": ["beige"] }
}
```

Code first removes templates that break `needs`. The rest are ranked by the weighted score, plus a small boost when the colour family matches. With `useBrand: true` colour is ignored and templates with `canRecolor: false` are removed. Then the agent sees the top 3 with their previews.

## Rules for writing the four texts

1. **Describe what makes it different.** If a sentence is also true of most other templates, delete it. "Modern, clean, professional" helps nothing.
2. **Name what can be seen.** "Oversized numbers on the left" is better than "eye-catching design".
3. **Topics only in `useCases`.** Give 4 to 6 broad ones from different fields. In `fits` or `style`, a word like "career" would pull in every career post, even when the layout is wrong.
4. **No "not for…" sentences.** Embeddings handle "not" poorly: "not for data" can match a search for data. Put it in `avoidWhen`. The same goes for "no photos": `needsPhoto` checks that.
5. **Colour names go in `metadata.colors`, and no font names.** In `style`, describe how they are used: "one strong accent colour", "heavy headline, light body".
6. **Style words come from one shared list** (minimal, bold, illustrative, editorial, playful, hand-drawn, photo-led, data-led, retro). Use 3 or 4 per template. "Minimal" must mean the same everywhere, and tags alone are too general, so a visual description always follows.
7. **Use the words the agent would use.** `fits`, `style` and `feel` are 1 to 4 short sentences, up to 50 words; `useCases` is a short list.
8. **Same order in every template,** so that differences come from the design and not from the writing style.

## Weak and strong

| | Weak | Strong |
| --- | --- | --- |
| `fits` | Great for business and marketing tips | Sets two options side by side, point by point, and ends with a clear winner |
| `style` | Modern and clean with nice typography | Editorial, minimal, data-led. Each slide is split down the middle, with matching rows on both sides and a thin divider |
| `useCases` | Business, marketing, any topic | Software comparisons, tool reviews, career choices, pricing decisions |
| `feel` | Professional and engaging | Calm and fair, like an expert weighing evidence for a careful buyer |

## How we know it works

1. Write info files for the 10 templates.
2. Write 30 searches as the agent would, and mark the right templates for each **before** running them. Include 5 where no template fits.
3. Measure how often a right template is in the top 3 (target: 90%) and is first (target: 70%). For the 5 with no fit, check that the agent says "none".
4. Compare with one combined embedding, and with the agent simply reading all 10 descriptions. Keep four embeddings only if they win. Also test without `useCases`, to see whether it helps or pulls in wrong layouts.
5. When a search fails, fix the description first, then the weights.

## For you to decide

1. **Colour:** does a template keep its own colours, or always take the user's brand colours? Suggested: brand colours when the user has a brand, otherwise the template's own.
2. **Style words:** is the shared list in rule 6 right?
3. **Weights:** is content shape right as the heaviest, or should style lead?
4. **Content shapes:** suggested are steps, list, comparison, story, data, myth vs fact, single idea and case study.
