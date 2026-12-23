---
name: social-post-design
description: How to design and polish a 1080x1350 social post so it looks like distinctive studio work, not a template.
version: 2
date: 2026-12-20
core: true
---
# Designing a social post

A post is judged in the first second, on a phone, among many others. Aim for work a good design studio would sign: one clear idea, one clear entry point, one memorable move, nothing that looks accidental, and nothing that looks like every other generated post. "Nothing is broken" is not the bar.

## Ground it in the material
The design comes from what the post says. Find the shape in the content (an order, a grouping, a contrast, a number, a moment) and let the layout show that shape. A layout that would fit any topic is a template.

## Reading order and focus
- One part is the focal point: the headline, a number, a diagram, an icon composition or an image. It is clearly the strongest thing on the page.
- The eye then moves in a clear order: focal point, support, details. Each step is visibly quieter than the one before.
- Be bold in one place. Let one element be the memorable thing; keep everything around it calm and disciplined.

## Type
- Sizes come from the type scale only: {{typeScale}}. Body text is never below {{minBody}}px.
- At most three text sizes on a page, plus a caption size.
- Headlines: tight line spacing (about 1.0–1.1), break at a natural phrase, never one word alone on the last line.
- Body lines stay under about 45 characters at post size.

## Space
- Fill the page by making content bigger before spreading it: the next type step, a larger number, icon or diagram, more room inside a module. Gaps between repeated items stay at most 64 px.
- A box holds content over most of its height. A tall box around two lines of text reads as empty, not as calm.
- Open space is good when it is deliberate: a single statement or number with balanced room around it. A hole left over at the bottom or inside a box is not.

## Alignment and spacing
- One alignment axis per page: everything shares a left edge, or everything is centred.
- Parts near each other share an edge or a centre exactly; near misses look like mistakes.
- Spacing follows multiples of {{spacingUnit}}px; related parts sit closer than unrelated ones. Keep at least {{margin}}px from every page edge.

## Colour
- Theme tokens only. One dominant colour, one supporting, one accent for the single thing that must pop.
- Text is plainly dark on light or light on dark; text over an image sits on a solid or darkened area.

## Visual material
- Icons can be large and can be the illustration: one hero icon, a group of icons, or an icon with labelled callouts. One stroke style per page.
- Diagrams (flows, cycles, trees, matrices, comparisons) are drawn with simple shapes and consistent strokes.
- Never draw figurative pictures (people, rooms, devices, scenes) in SVG; use a generated or uploaded image.

## Avoid
These are the current tells of generated design. They are defaults, not choices: use one only when the concept's direction says why it serves this material.
- A near-black background with one bright accent colour, the same on every post.
- Content chopped into identical rounded cards or panels, one per item, with one corner radius on everything.
- A small all-caps label above every heading or block ("STEP", "THE RULE", "OUTCOME", "TAKEAWAY").
- Numbered markers (01 / 02 / 03) when the order does not matter.
- One word of the headline picked out in a colour, italic or bold just for decoration.
- A box, banner or closing line that repeats the headline or the core message.
- Placeholder interface as decoration: rows of "ACCOUNT ••••", fake buttons, the same label repeated.
- Tall boxes stretched to fill the page around a little text.
- Everything the same size and centred, so nothing leads.
- Gradient washes, glows, blobs or abstract circles used as filler.
- Emoji as icons, or the same small icon-in-a-circle on every item.

## The final look
Before you answer, ask: "Would someone believe an AI made this in one go, from a template?" If yes, find what gives it away (a tell from the list, a stretched box, a bad break, a near-miss alignment) and fix it.

## Polishing someone else's request
- Keep the change the user asked for. Polish works around it.
- You may adjust any unlocked part to make the page work: size steps, widths, gaps, alignment, positions. Never reword text that states a fact; framing words change only when the user asks.
- Make the smallest set of changes that makes the page look finished, and say what you also adjusted.
