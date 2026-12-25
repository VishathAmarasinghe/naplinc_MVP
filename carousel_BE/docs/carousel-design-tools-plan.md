# Design tools: build a carousel by hand, fast

*Written 2026-12-24 after a look through every left panel of carouselmaker.co. **Status: step A commanded by the owner and built 2026-12-24 (result in section 8). Step B commanded and built 2026-12-24 (result in section 9). Step C commanded and built 2026-12-24 (result in section 10).** Belongs to `carousel-frontend-plan.md`; it would replace the first point of phase 4 there.*

## 1. The goal

Three ways to a carousel, in one editor, and you can switch between them at any time:

1. **AI makes it.** The chat, as planned.
2. **You pick a template** and it is filled with your words.
3. **You build it yourself**: colours, fonts, background and brand with one click each.

None of the design tools needs a model. They cost nothing and answer at once. What you pick by hand is locked, so the AI does not change it back.

**Rule (owner, 2026-12-24): no fixed places.** On carouselmaker.co an element, a logo or an arrow can only go to a few places. Here everything can go anywhere, in any size, angle, colour and strength, as often as you like. Ready positions are only a quick start. We warn when something gets hard to read; we do not forbid it.

## 2. What carouselmaker.co has, and what we have

| Their panel | What is in it | What we have | What we do |
|---|---|---|---|
| **Colours** | About 119 ready palettes of 3 colours in 9 groups (dark, light, vibrant, pastel, muted, earth, neon, one colour, trending). Own colours: background, text, accent. Slides can alternate | 15 palettes in 5 groups; the operation that changes all colours; a check that text stays readable | More palettes, own colours, "Your palettes", alternate slides |
| **Pattern** ("Overlay") | 36 patterns, strength, "Fade corner" | Dots only. The first carousel maker had 76 patterns and 6 textures, still in git | Bring them back, add size, colour and fade |
| **Gradient** | 8 ready ones made from the palette, 6 colourful ones, and an editor: straight or round, angle, several colours, strength | Straight, two colours | The same as theirs, mostly made of palette colours |
| **Element** | 42 decorations, emoji or own picture. Placed top and bottom, and runs over the edge into the next slide. Size, turning and place cost money there | Shapes and icons as normal parts | "Decorations", see 3.3 |
| **Picture behind a slide** | One upload per slide | The design can hold it, no button for it | Add it, with a colour over it so text stays readable |
| **Brand** | Personal (photo, name, handle), company (logo, name, website) or both. On or off for first, last and middle slides. Border of the photo | One brand file with name, handle, colours and fonts | Brand kit, see 3.4 |
| **Swipe sign, slide counter, engagement icons** | On and off, words, form (pill, round, sharp; filled or outline) | Drawn by the AI in its footer, page numbers count by themselves | Switches in the Brand part |
| **Fonts** | Pairs, one size slider, alignment, capitals | Four fonts by job, pairs, a catalog; no way to change them for the whole carousel | Add it |
| **Templates** | A list with 4 slides of each. "Apply", with or without sample words | 18 own templates, which only the AI uses | Gallery and "Apply", see 3.5 |
| **Randomize** | A new look by chance | Nothing | "Surprise me", always readable |

**Where we can be better:** their slides have a fixed layout, and only the look changes. Ours can be moved freely (phase 2). They never warn: a black gradient made the black name on the first slide unreadable, and nothing was said.

I take the ideas, not their pictures, palettes or templates. Ours stay our own.

## 3. How it works here

### 3.1 Where it is

The **Design** tab on the left gets parts that open and close: Template, Colours, Fonts, Background, Brand. "Surprise me" is at the top.

Every change goes to **all slides** or **only this slide**, with one switch at the top. Pointing at a palette, font pair, pattern or template shows it on the open slide; clicking applies it. Each click is one undo step.

### 3.1b Everything is a free part

Decorations, photo, logo, name line, swipe sign, page number and engagement icons are ordinary parts, like a text or a box in phase 2:

- **Anywhere:** drag, scale, turn, in front of or behind anything, also partly outside the slide. Several per slide, and different ones on each slide.
- **Any look:** colour, gradient or pattern as filling, line, strength, mirrored. Own pictures, SVG drawings and emoji work the same way as ours.
- **Linked over slides:** a part can be the same on several slides (all, the middle ones, or the ones you choose). When you change it on one, you choose "everywhere" or "only here". "Only here" keeps that slide different from then on.
- **Over the edge:** a part dragged over the right edge goes on at the left of the next slide. It stays one part: moving it on one slide moves both halves.
- **Ready positions** (corners, edges, middle, pairs) place it with one click; after that it is free.
- Patterns and gradients fill the whole slide, or any box, shape or panel.

### 3.2 Colours

- About 60 own palettes in the 9 groups, each checked for readable text. Later more, from what people really pick.
- Own colours: background, text, accent and second accent. The other shades are worked out. If the text gets hard to read, we say so and offer the nearest colour that works.
- "Save as my palette".
- Alternate: every second slide on the accent colour or a second background.
- **Tested on five real carousels:** 1,497 colours are used on their slides. 78% follow the palette today. Another 20% are written as fixed codes that are exactly a palette colour, so code can connect them. The last 2% stay as they are and are shown, so you can change them.

### 3.3 Background

Layers from bottom to top: **colours, gradients, pictures, patterns and textures, in any order and number**. Each has its own strength and can be moved up or down, or switched off. Decorations lie on top as free parts.

- **Pattern:** colour from the palette, size, strength, fade towards a corner or the middle.
- **Gradient:** ready ones in palette colours, so they change with the palette. Own ones: straight, round or in a circle, angle, middle point, as many colours as you like.
- **Decoration:** about 40 own drawings (rings, half circles, blobs, stars, arrows, dots). One click places them, on this slide or on all, also **over the edge between two slides**, so that swiping feels connected. They are free parts from the start (3.1b).
- The check for readable text works with the pattern, gradient and picture behind it, not only with the flat colour.

### 3.4 Brand

- **Brand kit:** photo, name, handle; logo, company name, website; your colours and fonts. Entered once, used in every new carousel, by hand or by AI.
- Show personal, company, both or nothing, separately for the first, middle and last slides.
- Swipe sign, page number and engagement icons on or off; round, soft or sharp form, and like everything else free in place and size (3.1b).
- It changes the name line that is already on the slides, wherever the AI or the template drew it. If a slide has none, it gets one in the look of the carousel.
- "Use my brand colours and fonts" in one click.

Until there is a login, there is one brand kit on this server. With users (phase 5) everyone gets their own.

### 3.5 Templates

A gallery with real pictures of the slides and filters (style, colour, use). Three ways to use one:

| Way | What happens | Risk |
|---|---|---|
| **Start with it** | New carousel with sample words that you replace, or from pasted text: one paragraph per slide | Low |
| **Take only its look** | Colours, fonts, background, decoration. Your slides stay as they are | Low |
| **Take its slides too** | Your words go into the template's layouts | The hardest part |

For the last one:
- A slide gets the template slide that fits its job (cover, step, comparison, number, closing) and its amount of text. Code does this, no model.
- **No word is lost.** What has no place, or is too long, is listed next to the slide: "Put it on the slide", "Leave it out" or, later, "Shorten in chat".
- Pictures, charts and drawings of the old slides do not fit into every layout. Such a slide keeps its own layout and takes the look only, and you are told.
- You see the result before you accept. Undo brings everything back.

### 3.6 Together with the AI

*Not built with steps A to C. Planned since 2026-12-25 in `carousel-frontend-plan.md`, section 5.10 and phase 3.*

- The AI gets your palette, fonts, brand and template **before** it draws, and can use the same patterns, gradients and decorations.
- What you picked by hand is locked for it.
- In the chat, "make it warmer" or "use a grid background" uses the same operations. These are small changes and need no new drawing.

## 4. What the backend needs

| # | Change |
|---|---|
| 1 | New background layers: pattern and texture; gradients with several colours, round and with strength; the same fillings for boxes and shapes. Old carousels stay valid |
| 1b | Linked parts: the same part on several slides, changed together or only here, and going on over the edge into the next slide. Also when slides are added, moved or deleted |
| 2 | One place for all palettes, patterns, gradients and decorations, used by the canvas, the export and the AI |
| 3 | One operation "change the look" for all slides, which also updates the style sheet. Today only the slides would change, and the AI would go on with the old colours |
| 4 | Connect fixed colour codes that are palette colours |
| 5 | Brand kit: read, save, photo and logo upload |
| 6 | Template list with pictures; "start", "look" and "slides" without a model. Filling a slide by slot already exists |
| 7 | The check for readable text over patterns, gradients and pictures |

## 5. The steps

| Step | What you get | Done when |
|---|---|---|
| **A. Colours, fonts, background** | Design tab with palettes, own colours, font pairs, patterns, gradients, free and linked decorations, also over the edge, picture behind a slide, "Surprise me" | Every palette and background on every test carousel keeps the text readable or warns; export equals the canvas; one undo brings it back |
| **B. Brand** | Brand kit, name line, photo and logo, swipe sign, page number, icons | A change of name or photo is right on all slides of all test carousels and templates |
| **C. Templates** | Gallery, start with one, take its look, take its slides, paste text | Each of the 18 templates on each test carousel: no word lost, nothing cut off or overlapping without being listed |

A comes first because B and C use it. None of the three needs a paid run. That the AI also uses the new backgrounds is a change to its instructions, tested with the paid run that phase 3 needs anyway.

**Order with the rest:** I recommend A, B, C **before** the chat (phase 3). They cost nothing, the OpenAI account has no credits now, and the chat can then use these tools from its first day.

## 6. Risks

| Risk | What we do |
|---|---|
| A slide by the AI looks wrong in other colours | Test all palettes on all test carousels, look at the worst ones, keep fixed colours visible |
| Full freedom makes linked parts confusing ("why did the other slides change?") | The part shows that it is linked and on how many slides; "everywhere" or "only here" is always one click |
| Too many choices make it slow to use | The best 8 first, "Show all" behind it |
| The old patterns look like the free "Hero Patterns" collection, which asks to be named (CC BY 4.0) | Check before use: name them, or draw our own |
| A template with your words looks poor | Look first, slides second; a slide that does not fit keeps its layout |

## 7. Decisions for the owner

| # | Question | My recommendation |
|---|---|---|
| 1 | Before or after the chat? | Before |
| 2 | Old patterns with their name mentioned, or own ones? | About 20 own ones first; no licence to think about |
| 3 | Clicking a palette: all slides or this one? | All slides, with a switch |
| 4 | Engagement icons (like, comment, repost, save)? | Yes, but off at the start; on LinkedIn they often look like advertising |
| 5 | A "made with Naplinc" mark on free accounts? | Later, with login and prices |

## 8. Result of step A (2026-12-24)

Built with the recommendations of section 7: own patterns only, and a click goes on all slides, with a switch for only the open one.

**What is there**

- **Design tab**: "Surprise me", the switch "All slides / Only this slide", then Colours, Fonts, Background and Decorations to open and close. Pointing at something shows it on the open slide; a click takes it, as one undo step.
- **Colours**: 60 palettes in 9 groups; own background, text and two accents, with the nearest colour that works when one is hard to read; "Save as my palette"; every second slide on the accent or on a second background; colours that do not follow the palette are listed and can be changed everywhere at once.
- **Fonts**: 51 pairs, shown in their own fonts, and font by font.
- **Background**: 22 patterns, 15 gradients, 5 textures, a picture with a colour over it. Every layer can be changed, moved up and down, hidden and removed.
- **Decorations**: 42 drawings of our own. They are ordinary parts. A box or shape can also have a gradient or pattern as filling, and a drawing can be mirrored. SVG drawings and emoji are under "Add".
- **Over the edge**: a part pushed over the left or right edge goes on on the next slide. It stays one part; it can be taken by either half. When all of it has left its slide, it moves to the other one.
- **Linked**: on all slides, the middle ones or chosen ones. A change is made "Everywhere" or "Only here"; the bar shows on how many slides the part is.
- **Hard to read**: after each change of the look the server reads the drawn pixels, and the Design tab lists what is hard to read, with one click to repair it.
- A new look also changes the style sheet, so the agents go on with the new colours.

**How it was tested**: no paid run.

- *Readable or warned*: `scripts/look-check.ts` put all 60 palettes and 42 backgrounds on all 7 test carousels (714 looks, 32,028 texts). 4,315 texts (13%) were called hard to read; for 94% of them a colour was offered that reads there, for the rest the advice is a weaker background. A second, rough reckoning from the colours alone found none that was not reported.
- *Export equals the canvas* and *one undo each brings it back*: `e2e/look.spec.ts`, with one new look (palette, fonts, pattern, gradient) on each of the 7 carousels, and with decorations over the edge. Fewer than 0.05% of the pixels differ.
- All 64 browser tests, 1,206 backend tests and 26 frontend tests pass.

**Limits, on purpose or still open**

- The agents do not use the new patterns, textures and decorations yet: that is a change of their instructions and needs a paid run.
- A background chosen by hand is not locked against the agents. Colours are.
- An SVG drawing becomes a picture (1600 px on its longer side), so its single colours cannot be changed.
- Words that go over an edge do not go on on the next slide by themselves, because that is mostly a slip. There is a switch for it.
- "Make them readable" gives words in the accent colour the text colour, so that emphasis is lost there.
- "Your palettes" is one list for the whole server until there is a login.
- The home page gets slow when many carousels have no preview picture yet and the server is busy: copying and renaming wait behind the previews (3.7 s instead of 0.5 s measured). This was so before step A.
- The layer of a part is changed on the slide it stands on, not from the slide where its other half shows.

## 9. Result of step B (2026-12-24)

**What is there**

- **Design tab, Brand**: photo, name, handle; logo, company, website. Saved once on the server and used by every new carousel. "Save and use here" also changes the open carousel.
- **The line already on the slides changes**, whoever drew it, as one undo step. Longer words get a little smaller if they must; when they still have no room, a line of our own takes over in a free place. If there is none, a notice names the slides.
- **Another name on an older carousel**: the panel says so and offers "Put my brand on it". Nothing changes by itself.
- **You, company, both or none**, for the first, middle and last slides, or for only the open slide. A slide without a line gets one in the look of the carousel, in a free place.
- **Signs**: swipe sign, page number, and icons for like, comment, repost and save (off at the start). Plain, round, soft or sharp; filled or outline. Everything is an ordinary part: it can be moved, sized and coloured like any other.
- **Your colours and fonts**: keep those of the open carousel, use them in one click.
- **The agents** start with the name, handle, logo, colours and fonts of the brand. Brand words need no approval before the export, unless they contain a figure such as "40%".

**Security**

- Names are checked on the server: one line, at most 40 characters (website 60), no hidden or direction-changing characters. They are always written as text, never as HTML.
- Pictures are read and written again by the server, so nothing but the picture stays; there are limits for bytes and pixels, and an SVG is turned into a PNG in the browser first.
- Only the photo and logo in use can be fetched from the brand folder. Other websites open in the same browser cannot change anything on the server.
- Two tabs: the second one is told that the brand changed, and does not write over it.

**How it was tested**: no paid run.

- *A change of name or photo is right on all slides*: `e2e/brand.spec.ts` does it on all 5 real carousels and all 18 templates, with a long name and a photo and then with a short name. On every slide the old name is gone, and the new one is inside the slide, readable, and not covered by other words. The export equals the canvas (fewer than 0.05% of the pixels differ), and undo brings the old design back.
- First, middle and last slides and the signs: on 7 of them. The form, a second tab and wrong input: `e2e/brand-kit.spec.ts`, with the real server.
- All 96 browser tests, 1,228 backend tests and 26 frontend tests pass.
- Once, one browser test found that a click on "Put my brand on it" had done nothing. It did not happen again in 160 repeats and in the full run. The likely reason is the development server, which was loading changed code at that moment; this is not proven.

**Limits, on purpose or still open**

- The agents do not draw the photo. After an AI run one click on "Put my brand on it" adds it. When an agent draws a slide again, the photo on that slide has to be put back the same way.
- Words that were made smaller for a long name do not grow again for a short one, except by undo.
- The place found for a new line is free, but it is not always the most beautiful one. It can be moved.
- On a slide with a picture or gradient behind it, it is not known whether new words can be read; the list "hard to read" says so afterwards.
- One brand for the whole server until there is a login.

## 10. Result of step C (2026-12-24)

**What is there**

- **Design tab, Template**: pointing at one of the 18 templates shows its look on the open slide. A click takes colours, fonts, background and drawing, on all slides or only this one, as one undo step.
- **Gallery** with pictures of every slide and filters for style, colour and use. A filter only offers values that still find something.
- **Take its slides too**: your words go into the template's layouts. You see every slide before and after, choose another layout or keep your own, and decide about each text that did not simply fit: it is smaller, it stands below the others, or you leave it out. Nothing changes until "Use these slides", and one undo brings everything back.
- **New carousel** on the start page: from the sample words, or from pasted text (one paragraph per slide, at most 10), which you see first.
- **The picture of a slide comes along** with the words that belong to it, a little smaller if it must.

**How the words are placed** (no model)

- Each slide gets the layout that fits its job and its amount of text. Up to three are tried. If none has room, the slide keeps its own layout, takes only the look, and says so.
- When something does not fit, the picture gets smaller first, then the text that is too long, then all words, down to a limit. What is still wrong is listed next to the slide.
- Words that the new colours or the template's drawing would make hard to read get a colour that reads, or the drawing is left off that slide.

**How it was tested**: no paid run.

- *No word lost, nothing cut off or overlapping without being listed*: `scripts/template-check.ts` puts all 18 templates on the 7 test carousels, once only the look and once the slides: 252 results with 1,620 slides. It counts the words a second time, apart from the code that places them. No word was lost, no problem was missing from the list, and undo brought every carousel back. 35 slides (2%) have a problem that is listed.
- Of the 810 slides that should get a template layout, 458 (57%) got one; the other 352 kept their own.
- `e2e/template.spec.ts` takes the slides of every template in the browser. The export equals the canvas (fewer than 0.2% of the pixels differ).
- All 118 browser tests, 1,241 backend tests and 26 frontend tests pass.

**Limits, on purpose or still open**

- 43% of the slides keep their own layout. The test carousels are drawn by agents and have large pictures; slides with mostly words fit more often.
- Layouts with charts are never used by hand: their drawing shows the amounts of the sample.
- "Shorten in chat" for a text that is too long comes with the chat.
- Pasted text gets no pictures.
- A look takes about 3 seconds after the click and slides up to 6, because every slide is measured. Pointing shows the look at once.
- A photo of the brand is not on a new layout; the review says so, and "Put my brand on it" adds it.
- Emphasised words lose their accent colour where it cannot be seen on the template's background.
