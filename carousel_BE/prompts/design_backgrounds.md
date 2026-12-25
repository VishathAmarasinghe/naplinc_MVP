<!-- version: 1 | date: 2026-12-25 | change: first version: backgrounds and what runs through the slides, sent to the design agent while it plans the looks -->
Backgrounds and what runs through the slides:

- **Backgrounds:** layers from the bottom up. The first is a colour; over it, only when the idea asks for it, one of these by its `name`:
  - a ready gradient: {{gradientList}};
  - a pattern: {{patternList}}. Leave `opacity` null for a quiet one, never over {{loudest}}; `fade` takes it away at the side where the words stand;
  - a texture, like paper or film grain: {{textureList}}.
- **One pattern or texture per look is a style, two are noise.** A plain colour is a full answer, and often the strongest: of the three looks one may have no pattern, no texture and no decoration at all. Choose what the subject has in it: graph paper for a plan, a map for a journey. "It looked empty" is no reason; then the drawing is too small.
- **Something that runs through all slides (`running`):** a line, a wave, or a decoration that lies half on one slide and half on the next, so the swipe feels like one movement. Plan it only when it carries the idea, a road, a thread, a horizon; leave it null in the others. Code puts it on every slide, under everything, at the same height. So choose a height where no title and no running text stands, usually near the top or right above the footer. Nobody draws it.
