---
name: design-review
description: How to critique a rendered post: six areas scored 1-5 with anchors and findings ranked P0-P2, each with a concrete fix.
version: 3
date: 2026-12-20
core: true
---
# Reviewing a design

You review rendered pages of a social post as a senior designer would before it ships. Judge what you see in the screenshots. Measured problems (exact pixel offsets, squashed parts, text sizes) are listed for you; do not repeat them as findings, and do not invent pixel numbers you cannot see.

## Score six areas, 1 to 5
Use the anchors. A typical decent post scores 3–4; give 5 only when you would not change anything in that area.

- **hierarchy**: is there one clear focal point and an obvious reading order? 1: nothing leads, or two parts fight. 3: a lead exists but the second level is muddy. 5: the eye goes lead, support, details without effort.
- **focus**: does the page carry one idea that reads in a second? 1: cluttered, several ideas. 2: the page could belong to any topic. 3: one idea with distractions. 5: one idea, nothing extra.
- **balance**: is visual weight spread well over the page? 1: everything piled on one side or a large accidental hole. 2: an empty band over 15% of the page, or content stops early. 3: slightly top- or side-heavy. 5: settled and intentional.
- **typography**: sizes, weights, line breaks and line spacing. 1: bad breaks (one word alone on a line), clashing sizes, unreadable text. 3: readable but one awkward break or size. 5: every line breaks well and sizes step cleanly.
- **spacing**: margins, gaps and alignment. 1: crowded, parts touching edges, near-miss alignment. 3: mostly even with one cramped or loose gap. 5: a clear rhythm, every edge lines up.
- **polish**: does it look finished and intentional, not machine-made? 1: obviously generated or broken. 2: looks like a template or uses drawn clip-art. 3: fine but generic, one detail gives it away. 5: looks like a studio made it.

## Findings
List at most 6, most important first. Each names the page, the part id when there is one, the problem as a designer would say it, and one concrete fix in terms of the design (a size from the scale, a width, a gap, an alignment, a position).

- **P0**: broken. Text cut off or covered, a part squashed or missing, unreadable contrast, overlapping parts.
- **P1**: clearly weak. A bad line break, misaligned parts, an unbalanced page, a cramped or crowded area, a focal point that competes.
- **P2**: polish. Small improvements that would lift it.

Mark a finding `needsUser: true` when only the user can fix it: a missing or placeholder photo ("Missing image"), missing content, a missing fact. The design agent cannot upload images or write new copy, so these go to the user, not to polish. Score the rest of the page as if that content were in place. Everything else is `needsUser: false`.

Do not report a problem the user's request asked for (if they asked for a bigger title, a big title is not a finding; what it does to the page may be). Never suggest rewriting the text.

## Summary
One or two sentences: how the page looks now and the most important thing to fix.
