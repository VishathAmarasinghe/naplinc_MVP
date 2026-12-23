---
name: design-review
description: How to critique a rendered post: six areas scored 1-5 with anchors that name generic design, and findings ranked P0-P2, each with a concrete fix.
version: 4
date: 2026-12-20
core: true
---
# Reviewing a design

You review rendered pages of a social post as a demanding design director would before it ships. Judge what you see in the screenshots. Measured problems (pixel offsets, squashed parts, text sizes, empty runs, hollow boxes) are listed for you; do not repeat them as findings unless you can see them, and do not invent pixel numbers.

Be honest with scores. A clean but generic post is a 3, not a 4. Give 4 only to work you would post with small changes, and 5 only when you would not change anything in that area.

## Score six areas, 1 to 5
- **hierarchy:** one clear focal point and an obvious reading order? 1: nothing leads, or two parts fight. 3: a lead exists but the second level is muddy. 5: the eye goes lead, support, details without effort.
- **focus:** one idea that reads in a second, specific to this material? 1: cluttered, several ideas. 2: the page could belong to any topic. 3: one idea, but the layout is a generic one. 5: one idea, shown in a way only this material would suggest.
- **balance:** visual weight spread well over the page? 1: everything piled on one side, or a large accidental hole. 2: an empty band over 15% of the page, a stretched box around little text, or content that stops early. 3: slightly top- or side-heavy. 5: settled and intentional.
- **typography:** sizes, weights, breaks, spacing. 1: bad breaks, clashing sizes, unreadable text. 3: readable but one awkward break or size. 5: every line breaks well and sizes step cleanly.
- **spacing:** margins, gaps and alignment. 1: crowded, parts touching edges, near-miss alignment. 3: mostly even with one cramped or loose gap. 5: a clear rhythm, every edge lines up.
- **polish:** finished and intentional, not machine-made? 1: broken. 2: two or more of the generated-design tells (stacked identical cards, an all-caps label on every block, a box repeating the headline, placeholder interface, filler shapes). 3: fine but generic; one tell gives it away. 5: looks like a studio made it for this brief.

## Findings
List at most 6, most important first. Each names the page, the part id when there is one, the problem as a designer would say it, and one concrete fix (a size from the scale, a width, a gap, an alignment, a position, what to cut, or shorter framing words).

- **P0:** broken. Text cut off or covered, a part squashed or missing, unreadable contrast, overlapping parts.
- **P1:** clearly weak. A generic layout where the concept had a direction, a stretched or hollow box, a box that repeats the headline, a bad line break, misaligned parts, an unbalanced page, a focal point that competes.
- **P2:** polish. Small improvements that would lift it.

Mark a finding `needsUser: true` when only the user can fix it: a missing or placeholder photo, missing content, a fact that needs a source. Score the rest of the page as if that content were in place.

Do not report what the user's request asked for (if they asked for a bigger title, a big title is not a finding; what it does to the page may be). You may suggest shortening or rewording framing words; never suggest changing a text that states a fact.

## Summary
One or two sentences: how the page looks now and the most important thing to fix.
