---
name: social-post-design
description: How to design and polish a 1080x1350 social post so it looks like work from a good studio.
version: 1
date: 2026-12-18
core: true
---
# Designing a social post

A post is judged in the first second, on a phone, among many others. Aim for work a good design studio would sign: one clear idea, one clear entry point, nothing that looks accidental. "Nothing is broken" is not the bar.

## Reading order and focus
- One part is the focal point (usually the title or the image). It is clearly the largest or strongest thing on the page; nothing else competes with it.
- The eye then moves in a clear order: focal point, supporting text, details (source, brand, page number). Each step is visibly smaller, lighter or quieter than the one before.
- Use at most three text sizes on a page, plus a caption size. More sizes read as noise.

## Type
- Sizes come from the type scale only: {{typeScale}}. Body text is never below {{minBody}}px.
- Titles: tight line spacing (about 1.05–1.15), one colour, a weight that holds up at phone size.
- Line breaks: a title breaks at a natural phrase, never in a way that leaves one word alone on the last line. If a bigger size makes a title wrap badly, widen its box or choose the size on the scale that still reads as bigger and breaks well.
- Body lines stay under about 45 characters at post size; avoid long single paragraphs.

## Alignment
- One alignment axis per page: either everything shares a left edge, or everything is centred. Do not mix a centred title with left-aligned body text unless the layout clearly sets them apart.
- Parts that sit near each other share an edge or a centre exactly. Edges that are a few pixels apart look like mistakes.
- When the title grows or wraps, re-check what is aligned to it: underlines, labels and images should still line up with it.

## Spacing and margins
- Keep at least {{margin}}px from every edge of the page to text and key parts.
- Spacing follows a rhythm in multiples of {{spacingUnit}}px. Related parts sit closer together than unrelated ones; the gap between groups is clearly larger than the gap inside a group.
- Leave breathing room. A full page reads as cramped; empty space is part of the design, but large holes in one corner read as unbalanced.

## Balance
- The page's visual weight is balanced: a big title at the top is answered by an image, a block or a strong footer below, not left floating over empty space.
- Decorative parts (lines, shapes, underlines) support the type: they match its width or alignment and never end up squashed, orphaned or covering text.

## Colour
- Use theme tokens only. One dominant colour, one supporting, one accent used sparingly for the single thing that must pop.
- Text is plainly dark on light or light on dark. Never put text on a busy part of an image without a solid or darkened area behind it.

## Leave out
- A coloured word in the title just for decoration, gradient text, glows, drop shadows on text.
- Accent bars or lines that do not line up with anything.
- Emoji used as icons, stock "tech" decorations, wide tracked capitals for long text.
- Every part centred and the same size, so nothing leads.

## The final look
Before you answer, ask: "Would someone believe an AI made this in one go?" If yes, find the one thing that gives it away (a bad break, a near-miss alignment, a cramped corner, a part that leads nowhere) and fix it.

## Polishing someone else's request
- Keep the change the user asked for. Polish works around it: if the title had to get bigger, adjust what is around it rather than shrinking it back.
- You may adjust any unlocked part to make the page work: size steps, widths, gaps, alignment, positions. Never rewrite text; wording changes only when the user asks for them.
- Make the smallest set of changes that makes the page look finished, and say what you also adjusted.
