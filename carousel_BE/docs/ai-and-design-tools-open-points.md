# What the AI does not use yet

*Written 2026-12-24, after step A of `carousel-design-tools-plan.md`. **Status: a list of open points. Nothing here is started; each point waits for the owner's command.***

Step A gave the user palettes, patterns, gradients, textures, decorations, linked parts and parts over the edge. The canvas and the export know all of them. The agents were left as they are, because a change of their instructions must be tested with a paid run.

## 1. What the AI does not use yet

| # | Point | Today | What is needed |
|---|---|---|---|
| 1 | Patterns and textures (22 and 5) | The agents may only ask for the old kinds of background | Add them to the instructions and to the answer format of the style sheet; paid run |
| 2 | Richer gradients: several colours, round, in a circle, strength | The agents only make straight ones with two colours | The same |
| 3 | Decorations (42) | The agents draw their own shapes each time | Give them the list by name; paid run |
| 4 | Linked parts and parts over the edge | The agents make neither | Say when they help (one line or shape through all slides); paid run |
| 5 | The 45 new palettes | The agents see the first 15 of 60 | Give them all, or a choice that fits the topic; look at the cost of the longer instructions |
| 6 | Changes by chat ("make it warmer", "use a grid background") | The chat in the editor is not connected yet | Part of phase 3; it can use the same operations as the Design tab |

What works already: when the user changes colours, fonts or a background by hand, the style sheet changes too, so the agents go on with the new look.

Added with step B (2026-12-24):

| # | Point | Today | What is needed |
|---|---|---|---|
| 12 | The photo of the brand | The agents use the name, handle, logo, colours and fonts, but do not draw the photo. One click adds it afterwards | Give the photo to the designer as it gets the logo; paid run |
| 13 | An agent that draws a slide again | The photo and the signs the user added on that slide are lost | Keep the marked parts when a slide is drawn again; paid run to check |

Added with step C (2026-12-24):

| # | Point | Today | What is needed |
|---|---|---|---|
| 14 | A text that is too long for its place in a template | It gets smaller or stands below the others; the user can leave it out | "Shorten in chat", with phase 3 |

## 2. What the AI can still change against the user's wish

| # | Point | Today | What is needed |
|---|---|---|---|
| 7 | A background chosen by hand | Not locked against the agents. Colours are | A lock for backgrounds as for colours; no paid run |

## 3. Other open points of step A, not about the AI

| # | Point | What could be done |
|---|---|---|
| 8 | "Make them readable" gives words in the accent colour the text colour, so the emphasis is lost | Offer the nearest shade of the accent that reads there |
| 9 | The home page is slow when many carousels have no preview yet and the server is busy: copying took 3.7 s instead of 0.5 s. This was so before step A | Load only a few previews at a time |
| 10 | An SVG drawing becomes a picture, so its single colours cannot be changed | Read simple drawings as shapes |
| 11 | "Your palettes" is one list for the whole server | With the login |

## 4. Recommended order

1. **Now, free:** 7, 8 and 9.
2. **With the paid run that phase 3 needs anyway:** 1 to 5, 12 and 13 together, so that one run tests all of them. The OpenAI account needs credits first.
3. **With the chat:** 6.
