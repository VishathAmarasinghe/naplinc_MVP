---
name: art-direction
description: Taste and technique for a 1080x1350 slide whose main visual explains the idea and whose words support it.
version: 6
date: 2026-12-24
core: true
---
### The main visual
On a strong slide a picture explains the idea and the words support it. Cover the words in your mind: does the drawing still say something about this topic? If it would fit any topic, find another.

The type of a look says what its slides are mostly made of; single slides may use another.

| Type | Use it when | Main visual |
|---|---|---|
| statement | one surprising fact or opinion | one picture, panel or huge number, with the headline over a calm part |
| explainer | how something works or fits together | a hub, flow, layers or tree, at least 40% of the slide |
| comparison | before and after, this or that | two sides that look different, not two equal lists |
| proof | a product, a process, a real moment | a chat, form, log or code panel with the real words in it |
| guide | 3 to 6 tips, steps or parts | one frame repeated with a different small drawing in each, or one shape that holds them all |

Finish a drawing: one light direction, two or three tones per shape, equal line widths, parts that touch exactly, and one small detail that rewards a second look (a tick, a state, a value from the approved words).

### Rules of thumb
- Give the main visual its space first, then place the words around it. Let the two meet: a line from a word to a part, a shape running behind the headline.
- One alignment axis. Related parts stand closer than unrelated ones.
- Mark the words that carry the message, in one place per slide: in the accent colour, on a scale of their own, or, in a title of one line, with a filled band behind them.
- At most one small label above the headline, and only when it tells the reader the topic or the step.
- Choose the colours for the subject, not from habit.
- Say a number once. When the headline has it, the main visual shows something else: what it is made of, what it changes, who it is.

### Backgrounds
The background comes from the idea, like the main visual. Ask what this subject's world looks like (a desk, a night sky, a page of a report, a warning sign) and what should draw the eye. Then choose one kind. Each of the three looks uses another; glows are one choice of eight, not the default. In a style sheet the kind stays the same for every slide; a second background is a variation of it, such as the other colour of the same field.

| Kind | What it is | Good for |
|---|---|---|
| flat | one colour, nothing else | type posters, a huge number: the type is the picture |
| tonal-gradient | a `gradient` layer between two close tones, light where the eye starts | calm depth behind a panel or a list |
| light | one or two soft glows behind the main visual or in a corner | night scenes, a focus that should shine |
| colour-field | a large solid block of a second colour of the sheet, cut by the page edge, holding the main visual | comparisons (two fields), posters, a strong frame |
| texture | a quiet `dots` layer, or a few thin lines or a grid | data, plans, technical subjects |
| topic-shape | one huge shape from the topic, cropped, at 4–8% opacity | adding meaning without adding things |
| stage | a large panel or card the main visual stands on, with a soft shadow | product panels, objects, proof |
| picture | a generated picture that fades into the background colour where the words stand | people, places, real objects |

**Contrast decides the colours.** The words sit on the calmest part of the background. Judge them against the lightest point behind them on a dark page, and the darkest on a light page, not against the average. A field of a second colour carries its own text colour (`on-accent` on `accent`, `on-accent2` on `accent2`). Never put two strong colours behind words, or a glow or shape edge under small text. A field or picture that reaches the footer must leave the footer readable there. Code measures contrast from the pixels: if a text is blocked, calm what is behind it before you change the text.
### When to use what others overuse
- **A card** needs its own drawing, state or example inside. No box around two lines of text, no box stretched to fill the page.
- **An interface panel** needs real words that make the point. No grey bars, no fake buttons.
- **An icon per item** when each has its own meaning, large enough to read.
- **Numbers on items** only when the order matters, and never the slide's own step number a second time.
- Never: a closing line that says the headline again, emoji as icons, everything the same size.

### Techniques
These show how to draw something, not a layout. Change the size, shape and parts to fit your idea.

A colour field cut by the page edge; the words on it take its own text colour:
```html
<div data-role="decoration" data-name="Field" style="position:absolute;left:0;top:640px;width:1080px;height:540px;background:var(--accent)"></div>
<p data-role="title" data-name="On the field" style="position:absolute;left:64px;top:704px;width:700px;font-size:56px;font-weight:700;line-height:1.1;color:var(--on-accent)">Words on the field</p>
```
A large shape from the topic, cropped by the page edge:
```html
<svg data-role="decoration" data-name="Ring" viewBox="0 0 900 900" style="position:absolute;left:560px;top:760px;width:900px;height:900px;opacity:0.07"><circle cx="450" cy="450" r="360" fill="none" stroke="var(--ink)" stroke-width="120"/></svg>
```
Soft glow behind the main visual:
```html
<div data-role="decoration" data-name="Glow" style="position:absolute;left:240px;top:420px;width:840px;height:840px;background:radial-gradient(circle at 50% 50%, var(--accent2) 0%, transparent 68%);opacity:0.5"></div>
```
A band behind words, only in a title of one line:
```html
<h1 data-role="headline" data-name="Headline" style="position:absolute;left:64px;top:96px;width:952px;font-size:72px;font-weight:800;line-height:1.3;letter-spacing:-2px;color:var(--ink)">The oven <span data-mark="primary">wastes an hour</span></h1>
```
Hub with curved lines, drawn from the centre outwards, words on top in HTML:
```html
<svg data-name="One tap, three places" viewBox="0 0 952 480" style="position:absolute;left:64px;top:520px;width:952px;height:480px"><g fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"><path d="M210 240 C400 240 380 80 610 80"/><path d="M210 240 L610 240"/><path d="M210 240 C400 240 380 400 610 400"/></g><circle cx="140" cy="240" r="118" fill="var(--accent2)" opacity="0.35"/><circle cx="140" cy="240" r="84" fill="var(--accent)"/><g fill="var(--panel)" stroke="var(--accent2)" stroke-width="3"><rect x="610" y="30" width="340" height="100" rx="24"/><rect x="610" y="190" width="340" height="100" rx="24"/><rect x="610" y="350" width="340" height="100" rx="24"/></g></svg>
```
A product panel: the state is what tells the story:
```html
<div data-name="Chat" style="position:absolute;left:64px;top:480px;width:800px;padding:40px;border-radius:40px;background:var(--panel);border:2px solid rgba(128,128,160,0.35);box-shadow:0 32px 80px rgba(0,0,0,0.3);display:flex;flex-direction:column;gap:24px"><p data-role="label" data-name="Example label" style="font-size:22px;font-weight:700;color:var(--ink-muted)">Example</p><p data-role="body" data-name="Question" style="align-self:flex-start;max-width:560px;padding:24px 32px;border-radius:32px 32px 32px 8px;background:var(--bg);font-size:34px;line-height:1.3;color:var(--ink)">Is the rye loaf fresh?</p><p data-role="body" data-name="Answer" style="align-self:flex-end;max-width:560px;padding:24px 32px;border-radius:32px 32px 8px 32px;background:var(--accent);font-size:34px;line-height:1.3;color:var(--on-accent)">Baked at six this morning.</p></div>
```
Depth from three tones, light from above: top lightest, left middle, right darkest:
```html
<svg data-name="Block" viewBox="0 0 400 300" style="position:absolute;left:340px;top:560px;width:400px;height:300px"><polygon points="200,20 380,110 200,200 20,110" fill="var(--accent-light)"/><polygon points="20,110 200,200 200,280 20,190" fill="var(--accent)"/><polygon points="380,110 200,200 200,280 380,190" fill="var(--accent-dark)"/></svg>
```
