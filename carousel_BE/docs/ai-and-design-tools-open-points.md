# What the AI does not use yet

*Written 2026-12-24, after step A of `carousel-design-tools-plan.md`. **Status: since 2026-12-25 all points are planned in `carousel-frontend-plan.md`, section 5.10 and phase 3; see the table in section 4. Steps A (the agents respect and see hand work), B (the chat) and C (the chat uses every design tool) are built since 2026-12-25. Step D (new carousels with all tools: points 1 to 5 and 12) is built since the same day. Nothing of it was tried with the real model yet.***

Step A gave the user palettes, patterns, gradients, textures, decorations, linked parts and parts over the edge. The canvas and the export know all of them. The agents were left as they are, because a change of their instructions must be tested with a paid run.

## 1. What the AI does not use yet

| # | Point | Today | What is needed |
|---|---|---|---|
| 1 | Patterns and textures (22 and 5) | The agents may only ask for the old kinds of background | Add them to the instructions and to the answer format of the style sheet; paid run |
| 2 | Richer gradients: several colours, round, in a circle, strength | The agents only make straight ones with two colours | The same |
| 3 | Decorations (42) | The agents draw their own shapes each time | Give them the list by name; paid run |
| 4 | Linked parts and parts over the edge | The agents make neither | Say when they help (one line or shape through all slides); paid run |
| 5 | The 45 new palettes | The agents see the first 15 of 60 | Give them all, or a choice that fits the topic; look at the cost of the longer instructions |
| 6 | Changes by chat ("make it warmer", "use a grid background") | Built in step C (2026-12-25): the chat can use every design tool of the panels | Paid run to check |

What works already: when the user changes colours, fonts or a background by hand, the style sheet changes too, so the agents go on with the new look.

Added with step B (2026-12-24):

| # | Point | Today | What is needed |
|---|---|---|---|
| 12 | The photo of the brand | The agents use the name, handle, logo, colours and fonts, but do not draw the photo. One click adds it afterwards | Give the photo to the designer as it gets the logo; paid run |
| 13 | An agent that draws a slide again | Built in step A (2026-12-25): they are kept, and what cannot stay is named | Paid run to check |

Added with step C (2026-12-24):

| # | Point | Today | What is needed |
|---|---|---|---|
| 14 | A text that is too long for its place in a template | Built in step C (2026-12-25): "Shorten in chat" writes the message, and the chat is told which texts are too long | Paid run to check |

Added with phase 4 of the frontend (2026-12-25):

| # | Point | Today | What is needed |
|---|---|---|---|
| 15 | Text effects (shadow, outline, hollow) | Only by hand | Add them to the instructions and the allowed operations after the paid test of phase 3 |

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

## 4. Where each point is done

Changed 2026-12-25: everything for the agents is now part of phase 3 of `carousel-frontend-plan.md`.

| Point | Where |
|---|---|
| 7, 8, 9, 13 | Phase 3, step A |
| 6, 14 | Phase 3, steps B and C |
| 1, 2, 3, 4, 5, 12 | Built in phase 3, steps C (chat) and D (new carousels); paid run to check |
| 10 | Later: only when somebody misses it |
| 11 | Phase 5, with the login |

A comparison of all design tools with the code of the agents found further points, for example that "make it warmer" does nothing after you clicked a palette. They are listed in section 5.10 of that plan.
