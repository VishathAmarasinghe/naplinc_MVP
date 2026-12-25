# Carousel frontend: the plan in 5 phases

*Written 2026-12-24 from a reading of `visual-builder/apps/web` and `carousel_BE`, with free tests on the carousel of paid run 3 (`scenario-c2-2026-12-24t07-07-fu17tv`). Updated the same day: the owner chose `carousel_maker_frontend` and the chat in the right sidebar. **Status: approved by the owner on 2026-12-24, with the bar above the slide and the "Part" tab on the left. Phases 1 and 2 were built on 2026-12-24, see "Result" there. Phase 3 was rewritten and commanded on 2026-12-25; it is being built in the order A, B, C, D. Steps A to D are built, see "Result" under each. Phase 4 was built on 2026-12-25 too, see "Result" there. Next: the owner reads the new instructions of the agents, then the paid test.** Why it was rewritten: since the design tools (`carousel-design-tools-plan.md`) are built, the agents must be able to use them too (new section 5.10, new steps in section 7). Backend plan: `carousel-plan.md`.*

## 1. The goal

One screen where a person turns an idea into a carousel **by talking to the agents**, and then changes anything **by hand or in chat**: click it, type in it, drag it, stretch its edges, restyle all slides, export.

**We call it done when**
- every visible part of the test carousels can be selected, moved and resized, and lands **within 1px** of where it was dropped;
- what you see on the canvas is what the PDF and PNG show;
- no edit is lost by a slow network, a reload, or the agent working at the same time;
- a new person makes, edits and exports a carousel without help.

## 2. What I found

The visual builder's frontend is a good base for the chat. **Its canvas cannot be copied as it is**, because the agents build slides differently from what that canvas expects.

### 2.1 Moving is broken on real slides
Agents place parts with plain CSS (`position:absolute; left; top`). The canvas only knows its own `position` field. In the four phase 2 and 3 carousels, 277 parts are placed with CSS.

| Tested on a real slide | Result |
|---|---|
| Free move, then drag the title by +200, +100 | **It does not move.** Its own `left/top` wins over the new position |
| The same for a part inside a box | **It jumps** 75px left and 521px up, then stays there |
| `move` on a note turned by 1° | Lands at +202, +96 instead of +200, +100 |
| `move` on a drawn shape that has a rotation | It loses its rotation |
| Change `left/top` directly, or `move` on a normal part | Correct to the pixel |

### 2.2 Other problems

| Found | What it means for the user |
|---|---|
| Every drag step checks the whole design (20 ms) and loads a new page frame (17 ms) | About 27 steps a second at best, before the layout checks. Changing the part in place takes under 0.1 ms |
| Only the right edge can be dragged, only on "free" parts | No real resizing |
| Text inside drawings (31 of 264 texts) cannot be typed in: browsers do not allow it in SVG | Double-click does nothing |
| Dragging a slide to a new place does not update its numbers | Slide 4 still says "Step 1" and page "2". The closing can be put first. Only the chat does this right |
| No multi-select, copy, paste, zoom, layers or rotation; snapping only to fixed page lines | Slow, imprecise work |
| Every edit waits for the server | It feels slow, and a lost connection loses the edit |
| Fonts per job, palettes, 10 slides, PDF, ZIP and post text exist only in this backend | The old panels do not know them |
| The old chat restores a run only if it is marked `engine: 'team'`; this backend no longer sends that | After a reload, the agents' work disappears from the chat |

### 2.3 What the backend must learn
The three slides drawn at once report under one name, so the app cannot tell which picture belongs to which slide. The chat does not know which slide is open. Section 6 lists all backend changes.

### 2.4 Review of `carousel_maker_frontend`
I opened it in the browser, light and dark, and read its code (Next 16, React 19, Tailwind 4, shadcn).

| Good, we keep it | Must change |
|---|---|
| Naplinc's own colours and font, light and dark | "Generate", "Import", "Select Template" and "Surprise Me" are buttons without a function |
| Settings on the left in clear, foldable sections | Slides are fixed forms (tagline, title, paragraph, swipe). They cannot show what our agents draw |
| Slides side by side, so you see how the swipe flows | Its data is another format, stored only in the browser. No undo, no export |
| The menu on a slide: add, copy, move, delete | It talks to the old backend (port 5510) |
| The text bar that appears while you type | White accent words cannot be read in the white input boxes on the right |
| Palette grid and font pairs with preview | The first slide starts far to the right and its neighbour is cut off; arrow keys only switch slides |

**So: its look and layout stay, what is behind them is replaced.**

## 3. Main decisions

1. **The app is `carousel_maker_frontend`** (decided by the owner). It keeps Next.js, port 3001 and its design, and talks to `carousel_BE` on port 5520.
2. **It uses the backend's own renderer, operations, measuring and checks**, straight from `carousel_BE/packages`. Then the canvas and the export follow the same rules. Tested: a small Next.js app with the same Next version and packages builds with them and they load, about 100 KB. The build therefore needs both folders.
3. **The slide becomes real HTML in a protected frame**, drawn by that renderer. A drawing library such as Konva or Fabric would need a second renderer, and the export would differ from the canvas.
4. **The chat comes from the visual builder, the canvas is written new.**

| Part | From | Decision |
|---|---|---|
| Page layout, left sidebar, sections, colours, buttons, theme switch | `carousel_maker_frontend` | Keep |
| Slides side by side, slide menu, text bar | `carousel_maker_frontend` | Keep the look, connect to the new data |
| Palette grid, own colours, font pairs, font search, text size | `carousel_maker_frontend` | Keep the look, fill from the new backend |
| Name, handle, photo | `carousel_maker_frontend` | Keep, connected to the real footer, cover and closing |
| "Counter & corners" | `carousel_maker_frontend` | Becomes "Footer and numbers" |
| Background patterns and textures | `carousel_maker_frontend` | Colours, gradients, dots and pictures now. The other patterns and textures are unknown to the backend; later if you miss them |
| Square format, "Import Carousel", fixed slide forms, old data stores | `carousel_maker_frontend` | Remove. The backend makes 1080 × 1350 only |
| Chat, agent lanes, thinking lines, question card, AI Elements | Visual builder | Copy and adapt |
| Text editing, picture cropping, icon picker, upload | Visual builder | Copy and adapt |
| Selection, dragging, resizing, saving | New | Write new, see 2.1 |

## 4. The screen

```
┌───────────────────┬────────────────────────────────────────────┬──────────────────┐
│ ✦ Carousel     ☾  │ ‹ Projects  Blameless reviews  ✓ Saved     │ CHAT             │
│ [✦ New carousel]  │                      ↶ ↷  History [Export] │                  │
│                   │        ┌── text bar while typing ──┐       │ You: …           │
│ [Design] [Part]   │                                            │ Thought briefly ⌄│
│                   │   ┌───────┐┌─────────────┐┌───────┐        │ Drawing slide 4  │
│ ▾ COLOR PALETTE   │   │       ││             ││       │        │ Designer →       │
│ ▾ TEXT SETTINGS   │   │ slide ││   SLIDE 3   ││ slide │        │   Content agent  │
│ ▾ BACKGROUND      │   │   2   ││  (editing)  ││   4   │        │ …                │
│ ▾ FOOTER, NUMBERS │   │       ││             ││       │        │                  │
│ ▾ NAME AND HANDLE │   └───────┘└─────────────┘└───────┘        │ [About: Title ×] │
│                   │   [1][2][3][4][5][6][7][+]  − 62% +  ⚠ 2   │ [Ask for a change]│
└───────────────────┴────────────────────────────────────────────┴──────────────────┘
```

- **Right: always the chat.** It can be made wider or folded away.
- **Bar above the slide: the quick changes.** It appears for every selected part, not only while typing. Text: font, size, colour, bold, highlight, alignment. Picture: replace, crop, frame. Every part: bring forward, copy, delete, "Ask in chat".
- **Left (changed 2026-12-25): a strip of icons with one panel beside it:** Templates, Colours, Fonts, Background, Brand, Elements, Pictures, Layers. Selecting a part does not switch the panel; place and size open with "Position" in the bar above the slide. The drawing above still shows the first version, which was:
- *First version:* **Left: "Design" and "Part".** "Design" is for the whole carousel, in today's sections. "Part" opens by itself when you select something and goes back to "Design" when you click beside the slide. It has everything the bar has no room for: exact position and size, spacing, corners, picture settings, layers. It replaces today's Slide Inspector on the right, so the chat never disappears while you edit.
- **Middle:** the slides side by side, as today. The slide you work on is large and in full view, its neighbours are partly visible. A small strip below is for jumping and reordering.
- Arrow keys move the selected part. They switch slides only when nothing is selected.
- Below 1280px wide, the left sidebar folds away first. Below 1024px, the app shows the slides, chat and text editing, without dragging.

### The same screen follows the work

| Step | In the chat | In the middle |
|---|---|---|
| **Start** | One box: idea, links, files. Options: number of slides, web search, look, name and logo | Templates to look at, recent carousels |
| **Words** | The agents at work, then "Check the words" | The storyline, slide by slide: every text can be edited, its facts and sources are beside it |
| **Three looks** | Drawings arriving, then "Pick a look" | Three large looks, each with cover and first slide. Pick one, ask for three more, or take the cover of one with the slides of another |
| **Drawing** | One line per slide; it opens to show the thinking | The strip fills up slide by slide. Look only, no editing |
| **Editing** | Ask for changes; every change has Undo | The full editor |

As you asked before, the agents' work **flows in the conversation and is not shown in cards**. Only things that need space, such as the words of 7 slides, open in the middle.

## 5. How editing works

### 5.1 Selecting

| You do | What happens |
|---|---|
| Point at something | A thin line shows what a click would select |
| Click | Selects the text, or the smallest named part, under the pointer |
| Double-click | Text: type in it. Picture: move it inside its frame. Drawing: go into it |
| `Esc` | One level up, then nothing selected |
| `Shift`+click, or drag over empty space | Selects several parts |
| Layers list | Finds covered parts; rename, hide, lock, reorder |

### 5.2 Moving
**Dragging always moves the part freely, and nothing else on the slide shifts.** The user never has to choose "free move" first. The code picks the right way for each kind of part:

| The part is | What is saved |
|---|---|
| Placed with CSS (most parts) | New `left` and `top`. A part held from the right or bottom is changed to left and top |
| In a row or stack | `move`: a shift from its own place, so its neighbours stay. "Back to its place" undoes it |
| A shape or word inside a drawing | `move`, converted to the scale of the drawing |
| Inside a turned box | The same, with the turn calculated in |

- Snaps to the other parts, equal gaps, the centre, and the margin and title line **of this carousel's style sheet**. `Cmd` switches snapping off.
- `Shift` keeps it on one axis. `Alt`+drag makes a copy. Arrow keys move 1px, with `Shift` 10px.
- X, Y, width, height and angle can also be typed.
- Several parts: align, spread evenly, group, ungroup.

### 5.3 Boxes, stretching and scaling: like Canva
The owner's example is Canva. I tested it on 2026-12-24 in their design "Green Audience Tips LinkedIn Carousel"; every test change was undone.

**What Canva does, measured**

| Part | Handles | Side handle | Corner handle |
|---|---|---|---|
| Text | 4 corners, left and right. **None at the top or bottom** | Only the width changes. The size stayed 128, the lines broke again, the height followed (717 → 1229) | Everything scales: size 128 → 77.2, width and height in the same ratio |
| Shape (the white box) | 4 corners, 4 sides | Only that side moves (height 184 → 305). The border keeps its thickness | Width and height change freely; a lock keeps the ratio |
| Graphic (the hand) | 4 corners only | None | Scales in proportion (131 × 130 → 305 × 303). The ratio lock cannot be opened |
| Several parts | 4 corners only | None | All scale together, distances too: text size 32.1 → 18 |

Also seen: the height of a text cannot be typed, it follows from the words. The opposite edge stays where it is. A small part gets an extra handle for moving, because its handles cover it. With a very narrow box, Canva breaks inside a word ("audienc-e").

**What we build**

| Part | Side handles | Corner handles |
|---|---|---|
| Text | Left and right: width, lines break again, height follows | Scale the text size and the box |
| Shape or panel without parts inside | All four sides | Free; `Shift` or the lock keeps the ratio |
| Panel or group with parts inside | The panel grows; what is inside keeps its size | Scale all of it together |
| Several selected parts | None | Scale all together, with their distances |
| Picture | The frame; the picture is cropped, never stretched | Scale the frame, same ratio |
| Drawing or icon | None | Scale, same ratio |

- **Better than Canva:** a text box cannot get narrower than its longest word, so no word is cut in two.
- Spacing given in px, corners and lines inside a group scale with it. The border of a single shape does not.
- Turning: a round handle below the part, around its middle, in steps of 1° (as in Canva); with `Shift` in steps of 15°.
- "Anchor" of a text box decides where it grows when words are added: down, up, or both ways. Default: down.

### 5.3b What you can do with text

| In Canva's text bar | In our app | Backend today |
|---|---|---|
| Font, size with − and +, colour | Yes, in the bar | Ready |
| Bold, italic | Yes, whole text or single words | Ready |
| Underline, strikethrough | Yes | Ready for the whole text; for single words the text format must be extended |
| Capitals (aA), alignment, transparency | Yes | Ready |
| Letter and line spacing | Yes | Ready |
| Bullet and numbered lists | Yes, phase 2 | Must be extended |
| Anchor of the text box | Yes, phase 2 | Must be extended |
| Effects: background | Yes, on single words | Accent colour ready; free colour, roundness and spread must be added |
| Effects: shadow, outline, hollow | Yes, phase 4 | Must be allowed first |
| Effects: curve, neon, glitch, 70s and similar | No. They would clash with the look our agents design | - |
| Copy style | Yes: take the look of one text and put it on another | Ready |
| Add heading, subheading, body text | Yes, in the carousel's own fonts and sizes | Ready |
| Page numbers | Yes, they follow the order of the slides | See section 6, item 5 |
| Animation, element timing, links | No. A PDF for LinkedIn is still | - |
| Translate, Magic Write | In the chat | Ready |

**How selecting works in Canva, and in our app:** one click selects the box, a double-click selects the words to type. Close to the part sits a second small bar: lock, copy, delete, more (and "Group" for several parts). The bar at the top shows only what fits the selected part. A right-click offers copy, copy style, paste, duplicate, delete, layer, align to page, lock.

**Position panel in Canva = our "Part" tab:** forward, backward, to front, to back; align to the slide, or to each other when several parts are selected; width, height, ratio, X, Y, angle; and a layers list with small pictures, where "Overlapping" shows only parts lying on each other.

### 5.3c Moving, colours, right-click and layout: Canva and our app
Second test on 2026-12-24, same design. All test changes were undone; after a reload the slide looked the same.

**Moving**

| Tested in Canva | In our app |
|---|---|
| Arrow key: 1px (1351 → 1350). With `Shift`: 10px (1350 → 1340) | The same |
| While dragging, a pink frame shows the margin (120px of 1200) and the part snaps to it. A dotted line shows an edge shared with another part | The same, with the margin of the carousel's own style sheet |
| X, Y and the angle count along live in the panel | The same |
| The small bar disappears while dragging, only a thin box stays | The same |
| Other parts never move | The same |
| Dragging from empty space, also from beside the slide, selects every part it touches. A group button appears | The same |

**Colours**

| Tested in Canva | In our app |
|---|---|
| A selected word gets its own colour, the rest stays | The same. The backend can already save this |
| The panel shows first the colours of this text, then of the design, then the brand, then a fixed set. Also a picker, a search ("blue", "#00c4cc") and gradients | First the colours of the carousel's palette, then the ones used on the slides, then a free colour with picker and code. No gradients on text |
| After a change: "Change all black → purple: current page / all pages" | "Only here / this slide / all slides". A palette colour changes everywhere through the style sheet |
| The background effect goes behind the **whole text box**, even when one word is selected. Settings: roundness, spread, transparency, colour. This design fakes the highlight on "understand" with a second text and a box | **Better: highlight on single words.** It stays with the word when the text wraps or moves. The accent highlight exists today; free colour, roundness and spread must be added |
| The text size changed for the whole paragraph, though only one word was selected | Size counts for the whole text part |
| Click on the empty slide selects the background; its colour is in the bar | The same |

**Right-click menu**

| On | Canva | Our app |
|---|---|---|
| Text | Copy, copy style, paste, duplicate, delete, layer, align to page, lock, link, comment, alternative text, AI writing, translate | Copy, copy style, paste, duplicate, delete, layer, align, lock, **Ask in chat** |
| Graphic, picture | The same without the AI text tools, plus download | The same, plus replace and picture description |
| Slide background | Copy page style, paste, duplicate page, delete background, add page, hide page, lock, guides | Paste, add, duplicate and delete slide, change background, show margins, **Redraw this slide in chat** |
| Several parts | Not opened | Group, align, spread evenly, duplicate, delete, lock |

Layer submenu in both: to front, forward, backward, to back, show layers. Shortcuts as in Canva: `Cmd+D` duplicate, `Cmd+]` forward, `Cmd+[` backward, with `Alt` all the way, `Alt+Cmd+C` copy style, `Alt+Shift+L` lock.

**Layout**
- In Canva every part lies freely on the page. Nothing arranges itself: when the title got taller, it ran over "Swipe for more".
- The left side has templates, but this design showed no separate "Layouts" tab.
- Our slides also have rows and stacks. Dragging inside them follows 5.2, so neighbours stay.
- When a text gets taller and touches another part, our app shows a warning with "Fix" (phase 4). It never moves other parts by itself.
- Another layout for a slide: "Redraw this slide" in the chat, with the words kept. This costs money and says so.

**Not tested in Canva:** cropping pictures (the first slide has none), `Alt`+drag to copy (the test tool did not hold the key), equal-distance guides. For these the plan keeps its own rules in 5.2 and 5.3.

### 5.4 Changing content
- **Text:** type on the slide; highlight, bold, italic, colour. Text in a drawing gets a small input box over it.
- **Add:** text, picture, icon, shape or line, in the carousel's fonts and colours.
- **Pictures:** replace, crop, zoom, flip, brightness, tint, rounded or oval frame.
- **Everywhere:** copy, paste (also to another slide), duplicate, delete, bring forward, send back.

### 5.5 One slide or all slides
This keeps a carousel consistent. After you change the size, font or colour of something that every slide has, a small question appears: **"Only here · All slide titles"**. The footer gets the same question. "All" goes through the style sheet, is done by code, and costs nothing.

The **Design** tab on the left changes the whole carousel: palettes and own colours, fonts per job, text sizes, corners, line width, name and handle.

### 5.6 Slides
Add, duplicate, delete, or drag to reorder. Page numbers and step numbers follow. The cover stays first and the closing last. A new slide is either empty or drawn by the agent; the second costs money and says so.

### 5.7 You and the agent at the same time
- The chat knows the open slide and the selected parts, shown as "About: Title ×".
- While the agent changes text or style, you can go on editing. Both changes are kept; on the same field, yours wins.
- While the agent draws one slide, only that slide is locked.
- What you change by hand is protected from the agent, shown by a small lock you can open. **A lock stops side effects, not your own wish:** what you ask for in the chat is done, also on a part you edited by hand (5.10, rule 2).
- Undo works for both, step by step. Undoing one older chat change uses its own Undo button.

### 5.8 Saving and coming back
**The rule: whatever the user does is saved by itself, and is there when they come back.** There is no Save button.

**While working.** An edit shows at once and is saved in the background: "Saving", "Saved", or "Offline, 3 changes waiting". Quick small steps, such as holding an arrow key, become **one** undo step. Waiting edits are also kept in the browser, so closing the tab does not lose them; they are sent at the next visit. If the design changed elsewhere, they are put on top of the newest version. What cannot be kept is named and never disappears silently.

**What is saved, today and with this plan** (checked in the code on 2026-12-24)

| What the user does | Backend today | Added by this plan | Phase |
|---|---|---|---|
| Move, resize, text, colours, slides | **Saved.** Every change is a new version | The new canvas uses it, with a queue and the browser copy | 1 |
| Undo and redo | **Saved**, also after a reload or server restart | - | 1 |
| Older versions | **Saved**, can be restored | A history list with names, times and pictures. Restoring brings back the matching style sheet too | 2 |
| Uploaded pictures | **Saved** in the carousel | "Your pictures", usable in every carousel | 5 |
| Chat | One chat per carousel, saved as plain text | Several conversations per carousel, with everything in them: see 5.9 | 3 |
| A carousel being made | **Saved.** It goes on when the tab is closed; after a server restart it can continue | The screen finds it again at the right step | 3 |
| Words changed before "Approve" | **Lost** on reload | Saved as a draft while typing | 3 |
| A message typed but not sent, start options and files | **Lost** | Text and options kept in the browser. Files are kept in the project | 3 |
| Text of the post | Saved, but only the agent can write it. No undo | The user edits it; it belongs to the version | 4 |
| Finished PDF, PNG and ZIP | Files stay on the server | A list of earlier exports, marked "older than your last change" | 4 |
| Own colours and fonts | Saved in the carousel | "Your palettes", usable again in new carousels | 5 |

**Coming back**
- The first page shows "Your carousels": picture, name, "edited 2 hours ago" and state (being made, waiting for you, finished). The last edited is first. Today the list knows only when a carousel was created.
- Opening one brings back the same slide, zoom, open panels and chat position. These are kept in the browser.
- Deleted carousels go to a bin for 30 days.
- **Other computer, other user:** this needs login and the database (phase 5). Until then everybody who opens the app sees the same list, so it is for our own tests only.

**Room on the server:** every change keeps a full copy of the design, about 45 KB. Old versions are thinned out: all of the last 100 changes, then one per hour, then one per day. Named and exported versions always stay. Test: a long editing day must stay under 20 MB.

### 5.9 Conversations
**The rule: every carousel has its own conversations, and an old one looks exactly as it did when it happened**, with thinking, pictures and changes.

**What the user can do** (top of the right sidebar)
- **New conversation**: an empty chat about the **same** carousel. The slides stay as they are.
- **History**: a list of this carousel's conversations, the last used first, with name, time and number of changes. Search over names and messages.
- Open an old one and go on writing in it. Rename or delete it.
- A conversation gets its name from the first message, without a paid model call.
- A new carousel starts with its first conversation: the idea, the words, the three looks and the drawing are all in it.

**What is saved in a conversation** (backend checked in the code on 2026-12-24)

| Part | Backend today | Added |
|---|---|---|
| Your messages and the final answers | **Saved**, but all in one list per carousel | Belong to a conversation |
| Thinking of the content and design agents, their tools and results, messages between them | **Recorded** per run, but not linked to the place in the chat | Shown again at the right place, folded, opens on click |
| Thinking of the chat agent, when you ask for a change | **Not recorded**, only its short notes | Recorded in the same way |
| Your answers on buttons: words approved, look picked, "three more" | Not in the chat | One line each, for example "You picked look 2" |
| What a message was about: selected parts, open slide, files | **Not in the chat** | Saved with the message; a click selects the part again, if it still exists |
| Changes with their version and Undo | Recorded per run | Shown with the message that made them |
| Errors and stopped runs | Error recorded per run; the chat then has a question without an answer | "Stopped" or the reason, with "Try again" |
| Cost and time | Saved per run | Linked to the message, for us; not shown to customers |

"Thinking" is the readable summary that the model gives. OpenAI does not hand out the full inner thinking, so nobody can save that. Sometimes a step has no summary; then only the action is shown.

**What the agents remember**
- Always, in every conversation: the carousel as it is now, its style sheet, approved facts, post text and what you locked.
- Only from the open conversation: the last 6 messages, as today, plus a short list of the changes made earlier in it. The list is written by code and costs almost nothing.
- Nothing from other conversations. That is the use of a new one: a fresh start when the talk went in a wrong direction.
- Old thinking is saved for people to read. It is not sent to the model again, because that would make every message more expensive.

**Rules**
- One job at a time per carousel, also with several conversations. If another one is working, the chat says so and links to it.
- A running job goes on when you switch conversation or close the tab. When you return, you see what happened meanwhile and it continues live.
- Deleting a conversation never changes the slides. It goes to the bin for 30 days with its thinking.
- Undoing an old change from an old conversation works as long as the part exists; otherwise the app says why not.
- Restoring an older version keeps all conversations and adds the line "Version 12 restored".
- A copied carousel starts with an empty conversation. A deleted carousel takes its conversations to the bin.
- "Make a carousel about something else" in an existing carousel offers a **new** carousel and does not overwrite this one.
- Long conversations load the newest part first and older parts while scrolling up.

**Room on the server:** text and thinking are small and stay until the user deletes them. The agents' working pictures are the big part. 30 days after a carousel was last edited, only the small previews of them are kept.

### 5.10 The agents can do what you can do by hand
**The rule (added 2026-12-25): everything the left panels and the bar can do, you can also ask for in the chat, and the agents can use it when they make a new carousel.** Same operations, same result, same undo.

The open points come from `ai-and-design-tools-open-points.md`. I then compared every design tool with the code of the agents and found more. Those marked ✔ were tried on a copy of a real carousel, without a model; the others were read in the code.

**A. What goes wrong today when the agents meet your hand work.** These are faults, and they come first.

| # | Today | What we do |
|---|---|---|
| 1 ✔ | You click a palette. Then you write "make it warmer": **nothing changes**, because the palette locked the colours | Rule 2 below |
| 2 ✔ | You highlight a word. Then "make this shorter" is refused, because the text is locked. The same for "delete slide 4" when you edited anything on it | Rule 2 below |
| 3 ✔ | When the AI rewrites a text, the colour, underline and highlight of single words are lost. It can only write bold, italic and the two marks | It can write all of them; code puts them back on words that stay |
| 4 ✔ | A part that is linked over several slides: the AI changes one copy and the others stay as they were | "Everywhere", as on the canvas, unless you say "only here" |
| 5 ✔ | The AI does not see backgrounds, links, or that a part is locked as a whole. Its list of the carousel is the same with and without them | They are in the list |
| 6 ✔ | A background you picked by hand can be replaced without a word | A lock for backgrounds, as for colours |
| 7 ✔ | Slides with colours of their own ("every second slide") do not follow when the AI changes the colours | They follow, by the same code as in the Colours panel |
| 8 | "Draw slide 4 again" loses what you added there: photo, signs, decorations, linked parts, the slide's own colours and fonts, its background | These parts are kept. What cannot stay is named |
| 9 | **A carousel made without the AI** (from a template or pasted text) has no style sheet and no storyline. "Change the font everywhere" and "draw this slide again" are refused there | Code makes both from the slides, without a model, the first time they are needed |
| 10 | After an AI change, only the layout is checked. Words that are hard to read over a pattern, gradient or picture are not noticed | The check that reads the pixels, on the changed slides, as in the panels |
| 11 | When the AI changes a background, the style sheet would not know it | The style sheet follows, as it does for your changes |

**B. What the chat learns**

| You write, for example | What happens | Costs |
|---|---|---|
| "Make it warmer", "use my brand colours", "every second slide darker", "only slide 3 in blue" | Ready palettes, yours, or own colours; all slides or one | One short answer of the model |
| "Use a grid background", "a soft round glow behind the cover" | All patterns, textures and gradients, with strength, size and fade | The same |
| "Put a big ring half off the page", "let an arrow run into the next slide" | Any of the 42 decorations, or a shape, icon, text or picture. Free in place, size, angle and strength, on one slide or linked, also over the edge | The same |
| "Turn it a little", "centre it", "behind the text", "lock this" | Turn, scale, align, layers, group, hide, lock | The same |
| "Show my photo on the first and last slide", "no page numbers" | The brand line and the signs of the Brand panel | The same |
| "Make it look like the template Sunrise" | Takes the look. "Use its slides too" opens the before and after view of the Templates panel; you decide there | The same |
| "Copy slide 3" | Copies it, numbers follow | The same |
| "Make everything readable" | The repair of the panel, but **the accent keeps its colour family**: the nearest shade that reads | The same |
| You add a picture to the message: "use this as the background" | Upload in the chat; the picture is placed, or replaces one | The same |
| "Make a picture of a baker for the cover" | A new picture | $0.06 per picture; the chat says so first |
| "Shorten what does not fit" | The texts that are too long for a template's layout. The button "Shorten in chat" stands beside them | The same |

**C. What the agents learn for a new carousel**

| What | How |
|---|---|
| Patterns, textures, rich gradients | Can be the background of a style sheet, and the filling of a box or shape |
| Palettes | All 60 can be used. To keep the instructions short, code shows about 20 at a time, from all groups, changing from carousel to carousel. Today it is always the same 15 |
| Decorations | By name, like icons today, in the colours of the look |
| Something that runs through all slides (a line, a ring over the edge) | Planned **once in the style sheet**. Code puts it on the slides before they are drawn, because three designers work at the same time and cannot see each other's slides |
| Photo of the brand | Given like the logo: placed, never redrawn. Only where your brand settings show it |
| What you chose at the start | Also background and photo, not only colours, fonts, name, logo and template. These choices are then locked, as if you had picked them in the panels. Today they are not |
| The second designer who reviews | Knows these tools: a quiet pattern is no mistake, a pattern that disturbs the words is |

**Rules**
1. **Warn, never forbid** also holds for the chat. When a wish makes something hard to read, it is done and said.
2. **Your wish beats a lock; a side effect does not.** "Make the title shorter" may change a title you wrote by hand. "Make slide 4 calmer" may not. The agent must quote the words of your message that ask for it, and code checks that they are there. The answer says what was replaced, with Undo. A part you locked as a whole with the padlock always stays; the chat offers to unlock it.
3. **More tools must not mean more decoration.** The instructions say when *not* to use them: at most one pattern or texture per look, and a decoration needs a reason. One of the three looks may be completely plain.
4. **One code for hand and AI.** Some of it lives only in the frontend today (linked parts, decorations, over the edge, the place for the brand line). It moves into the shared packages; the panels must work exactly as before.
5. **Everything is one undo step per message**, except a slide that is drawn again: that is a step of its own, as today.

**Not in phase 3:** single colours of an SVG drawing (open point 10) and a list of palettes for each user (11, with the login in phase 5).

## 6. Backend changes

| # | Change | Why | Phase |
|---|---|---|---|
| 1 | `move` is applied before a rotation and works on shapes that have one; `free` drops the old `left/top` | The errors in 2.1 | 1 |
| 2 | New operation `scale`: one part with everything in it | Corner handles | 2 |
| 3 | All ways of moving a part count as one lock | Otherwise the agent could move back what you placed | 1 |
| 4 | Every batch has its own id | A repeated save after a lost answer is not applied twice | 1 |
| 5 | Slide operations for the canvas that fix page and step numbers and keep cover and closing in place | 2.2 | 2 |
| 6 | Read and change the style sheet without the model | "All slide titles", the Design tab, checks | 4 |
| 7 | Rename, copy and delete a project; list with a picture | Projects page | 1 |
| 8 | `slideId` on the agents' events | To show three slides being drawn at once | 3 |
| 9 | Numbered events, and joining a running stream again | Reload in the middle of a run | 3 |
| 10 | The chat gets the open slide and several selected parts | "Make this slide shorter" | 3 |
| 11 | Stop for chat changes, not only for new carousels | A stop button that always works | 3 |
| 12 | `draw_slide` saves if **that slide** did not change | Today, editing any other slide throws away a drawing that was paid for | 3 |
| 13 | A mixed look is also marked as being finished | Today only a normal pick is, so a reload shows the wrong step | 3 |
| 14 | Template pictures can be loaded; read and save the post text | Start screen, export | 3, 4 |
| 15 | Colour palettes and font pairs of the old backend are compared with the new ones; missing good ones are added | The left sidebar keeps its choice | 4 |
| 16 | Text format: underline and strikethrough on single words, highlight in any colour with roundness and spread, lists, anchor; later shadow and outline | 5.3b, 5.3c | 2, 4 |
| 17 | A carousel knows when it was last edited, its state and its picture; bin instead of deleting at once | "Your carousels" | 1 |
| 18 | Drafts of the words before "Approve" | Coming back in the middle | 3 |
| 19 | Style sheet, slide information and post text belong to each version, so undo and restore bring back all of them together | Today the post text and slide information have no history | 2, 4 |
| 20 | Old versions are thinned out | Room on the server | 5 |
| 21 | All of this in the database and file storage, per user, with backups | Coming back from any computer | 5 |
| 22 | Conversations: create, list, search, open in parts, rename, delete. Every message and run has a conversation id. The old single chat becomes the first conversation | 5.9 | 3 |
| 23 | One saved, ordered history per conversation: messages, thinking, tools, answers on buttons, changes, errors | An old conversation looks as it did | 3 |
| 24 | The chat agent's thinking is recorded like that of the other two | Today it is lost | 3 |
| 25 | The agent gets only the open conversation: its last 6 messages and a list of its earlier changes | A new conversation is really a fresh start | 3 |
| 26 | A wish in the chat opens a lock, with the quoted words checked by code; a lock for backgrounds | 5.10, A1, A2, A6 | 3 |
| 27 | The chat agent writes texts with colour, underline, strikethrough and highlight | A3 | 3 |
| 28 | Linked parts, decorations, over the edge and the place of the brand line move from the frontend into the shared packages | One code for hand and AI | 3 |
| 29 | The agent's list of the carousel names backgrounds, links, locks, hidden parts, brand parts and slides with colours of their own | A5 | 3 |
| 30 | `restyle` also for ready palettes, one slide, and every second slide | A7, B | 3 |
| 31 | New tools of the chat agent: background, add and arrange parts, brand, template, picture; `edit_slides` can copy | B | 3 |
| 32 | A slide that is drawn again keeps the parts, colours and background the user gave it | A8 | 3 |
| 33 | Style sheet and storyline made by code for a carousel that has none | A9 | 3 |
| 34 | The pixel check after every change by the agent; the style sheet follows its backgrounds | A10, A11 | 3 |
| 35 | Style sheet: rich backgrounds, and a part that runs through the slides. Old style sheets stay valid | C | 3 |
| 36 | Start choices with background and photo; they are locked in the finished carousel | C | 3 |
| 37 | The home page loads only a few previews at a time (open point 9) | Copying a carousel took 3.7 s instead of 0.5 s | 3 |

After item 1, an old design that has both `move` and a rotation may shift by a few pixels. Checked on 2026-12-24: none of the 176 saved projects has such a part.

## 7. The phases

Phases 1 and 2 cost nothing: they use carousels we already have. Phases 3 and 4 are built with the fake model. Phase 3 ends with a paid test, which I ask for first; in phase 4 only "Fix in chat" and the check of claims use the model.

### Phase 1: a canvas that moves things correctly
The riskiest part comes first.
- `carousel_maker_frontend` connected to `carousel_BE`: shared packages, port 5520, one address for the browser. First check: the live chat stream passes through Next.js without being held back.
- Projects page; the slides side by side, now with real carousels; strip and zoom. The right sidebar is already there, still without the chat.
- The old slide forms and data stores are removed once the new canvas shows the same screen.
- New canvas: changes are made in place and only changed parts are redrawn.
- Selecting, moving, snapping, arrow keys, typing in text.
- Resizing single parts as in 5.3: text (sides and corners), shapes, pictures, drawings.
- The text bar: font, size, colour (whole text or single words), accent highlight on single words, bold, italic, capitals, alignment, spacing, transparency.
- Live guide lines: margin frame, middle, edges of other parts.
- Instant saving with a queue and a copy in the browser, undo and redo. "Your carousels" with last edit and state; opening one returns to the same slide.

**Done when** an automatic test drags **every** selectable part of the four phase 2 and 3 carousels and one filled template, and each lands within 1px, also after a reload. Closing the tab in the middle of an edit and coming back shows the edit. A drag stays under 16 ms per step.

**Result (2026-12-24, no paid runs):**
- All 1,366 selectable parts of five real carousels and two templates were dragged with a real mouse: each landed within 1px, nothing beside it moved, and all was the same after a reload. Slowest step 5 ms.
- 356 parts were stretched: the opposite side stays, saved = seen. Pictures, icons, turned and free parts are not in these carousels, so they have a test with parts made for it.
- Tested in the browser: typing and closing the tab at once, no connection, two tabs, undo and redo also after a reload. In the unit tests also: lost answers from the server.
- Slides with moved parts look the same in the canvas and in the server's picture (at most 0.02% of the pixels differ clearly).
- Different from the plan: a small part gets handles further out instead of an extra handle for moving. Words inside a line are moved by `left/top`, because `move` does nothing to them.
- Left for phase 2: typing words inside drawings (size, colour and place already work), scaling a group with everything in it, equal gaps, `Alt`+drag.
- The old forms and stores are removed; phases 2 and 4 can take the look of their panels from git.

### Phase 2: the full editor
- Several parts: scale together, align, group. Turning, layers, copy and paste, copy style, right-click menu.
- Panels and groups scaled with everything in them; lists, underline and strikethrough on single words, anchor.
- Adding parts, pictures and icons, text in drawings, properties for every kind of part.
- Slide operations with correct numbers, history with "restore this version".

**Done when** you rebuild one slide by hand to your liking without the chat, and the PNG export equals the canvas.

**Result (2026-12-24, no paid runs):**
- A slide was emptied and rebuilt by hand in a browser test: box, title, list with underlined and highlighted words, turned arrow, icon. Its exported PNG equals the canvas.
- 480 random edits of 18 kinds on four carousels (three rounds of 40 each): none was refused, the server had the same as the canvas, every exported slide equalled the canvas (under 0.05% of the pixels differ clearly), and undo brought back the first state exactly.
- The checks of phase 1 again with the new canvas: 1,366 parts dragged and 357 stretched, none wrong, all the same after a reload; slowest step 5 ms.
- Loading and saving are quicker: the design schema was built anew for every part it checked. Checking a design now takes about half the time.
- For people who ask their system for less motion, the rail jumps to a slide instead of gliding.
- One more test for each function: several parts, groups, scaling a panel with everything in it, turning, align and spread, copies on the same and on another slide, layers, lock and hide, right-click, background, lists, anchor, words in drawings, new parts, pictures in their frame, slides, versions.
- Style sheet and slide information now belong to a version, so undo and restore bring them back too (section 6, item 19). The post text has no history yet; it comes with the export in phase 4.
- Different from the plan: "Copy style" is put on the next part that is clicked. A picture is moved in its frame after a double click, with a zoom slider in the bar. An icon, a shape or a word that is copied out of a drawing gets a small drawing of its own.
- Not built, because it belongs to later phases: "Ask in chat" and "Redraw in chat" in the menus (3); "Only here / All slides", shadow and outline (4).

### Phase 3: chat, making a carousel, and agents that use every tool
*Rewritten 2026-12-25.* It is larger than before, so it has four steps. Each works by itself and can be commanded alone. Steps A to C cost nothing.

**Step A: the agents respect and see your work** (backend; 5.10 A)
- The 11 faults of 5.10 A. Items 26 to 30 and 32 to 34, and 37.
- "Make them readable" keeps the accent's colour family.

*Done when* each of the 11 cases has a test that fails today and passes then, on the real test carousels and on one made from a template without the AI; and all browser tests of the panels still pass after the move into the shared packages.

**Result of step A** (built 2026-12-25; nothing was paid)
- All 11 faults are fixed, each with a test (`packages/agent/src/chat/edits.test.ts` and `template.test.ts`), and tried on copies of the real carousels without a model.
- When the words of your message ask for a change, the agent quotes them, and code checks that they are there. Then your hand edit is replaced and the answer says so. A part with the padlock stays in any case.
- Linked parts, decorations, mirroring, gradients and patterns are now one code for hand and AI (`packages/ops`). Three things stayed in the frontend, because they read the drawn page of the browser: what lies over an edge, the free place for the brand line, and linking a part to other slides. In step C the server does the same with its own measuring browser.

**Step B: the chat in the right sidebar**
- The chat from the visual builder, adapted to carousels and slides.
- Conversations as in 5.9: new, history, search, rename, delete; thinking and changes saved in each.
- "Ask in chat", "Redraw this slide in chat" and "Shorten in chat" where they were left out in phase 2 and in the templates; "About: Title ×"; upload of pictures; stop.
- Items 8 to 12 and 22 to 25.

*Done when*, with the fake model, a reload at any moment goes on where it was. An old conversation, opened after a server restart, shows the same messages, thinking and changes as when it was live. A new conversation knows the carousel but nothing of the old talk.

**Result of step B** (built 2026-12-25; nothing was paid)
- The chat of the visual builder, in the right sidebar: thinking, one short line for each tool, the messages between the two agents, every look and slide as one line that opens, changes with Undo, and the answer.
- A live conversation and an old one are drawn from the same recorded events by the same code, so they look the same. Every message has its own number and record. A page that is opened again asks for the events it does not have yet.
- A lost connection, a reload, another tab and another conversation do not disturb a job. If the server stops, the message says so and offers "Try again", or "Go on" for a carousel that was being made.
- "Stop" does not wait for the model any more. What was saved before stays.
- The conversation is about the selected part or parts and the open slide; the × leaves the part out. Your unsaved edits are saved before a message is sent. You can edit on while the agents work.
- "Ask in chat", "Redraw this slide in chat" and "Shorten in chat" open the chat with the sentence begun. Nothing is sent by itself, because it costs.
- **The making of a carousel already works in the chat**, with small cards for the words and the looks. Step D gives them the room of the middle, and adds the start box and documents.
- Different from the plan: a picture you send is seen by the agent and lies in the Pictures panel, but the agent cannot place it yet (step C). When a slide was drawn again, or an older version was brought back, "Undo" on the card works only while that is the newest version; after that it opens the list of versions. "Make a carousel about something else" offers a new carousel only from step D on.

**Step C: the chat can use every design tool** (5.10 B)
- Item 31, the new instructions for the chat agent, and the picture tool.
- "Use its slides too" opens the before and after view that exists.

*Done when* every row of 5.10 B has a test with the fake model: the same wish by hand and by chat gives the same slides, and one undo brings them back. **A list compares every function of the panels with the chat; a function without a tool must stand there with a reason.** So nothing is forgotten when a panel grows.

**Result of step C** (built 2026-12-25; nothing was paid)

- **Seven new tools of the chat agent**: `background`, `add_part`, `arrange`, `brand`, `use_template`, `make_readable`, `make_picture`. `edit_slides` can also copy a slide and add an empty one.
- **One code for hand and chat.** The code that changes parts moved from the editor into a package of its own, `carousel_BE/packages/hands`. The editor uses it on its canvas. The server runs the same code in its own browser. The panels work as before.
- **Proof that both do the same**: `e2e/chat-tools.spec.ts`, `e2e/chat-parts.spec.ts` and one test in `brand-kit.spec.ts` click something, take it back, ask the chat for it and compare the slides; then Undo in the chat brings the old slides back. Every row of 5.10 B that changes the slides is compared, except a new picture (`make_picture`) and a text that is shortened: those have no click that does the same. `chat/tools.test.ts` in the agent package has a test for every row of 5.10 B.
- **The list of all functions** is a test: `lib/carousel/chat/panels.test.ts`. A new function in a panel fails there until it has a tool or a reason. Only by hand are: unlocking, writing the brand itself, choosing a file, the clipboard, "Surprise me", redo, and choosing an older version. The chat can lock a part, but never unlock one.
- **"Use its slides too"** opens the before and after view after the answer. The user decides there; the chat changes nothing. The line in the chat opens it again later.
- **A picture costs $0.06.** The agent must say the price first. Code checks that the price was named and that the user said yes, and makes at most one picture per message.
- **The instructions are version 10** (`prompts/chat_agent.md`). They also say when not to use a tool: at most one pattern or texture, and a decoration only when it is asked for.

**Found by the comparison, and put right**
- A ready palette chosen in the chat also changed text sizes and thin lines. Now it changes only the colours, as in the panel. The same is true for own colours and fonts.
- After a change by the chat the editor did not look for words that are hard to read. Now it does.
- An icon asked for by a word ("rocket") was never added, only one with its full name. Now both work.
- A pattern in a box had another colour and strength than from the panel. Now it is the same, and a pattern that is there keeps how it looks.

**Not known yet**
- All tests use a scripted model. Whether the real model chooses the right tool, and few of them, shows only in the paid test.
- Making a picture was tested with a made-up answer of the picture model, not in the browser tests.

**Step D: making a new carousel in the app, with all tools** (5.10 C)
- Start box, storyline, three looks, mixing, drawing progress, stop and continue. Items 13, 14 (templates), 18, 35, 36.
- New instructions for the design agent and the reviewer. **You read them before anything is paid.**

*Done when* the whole way works with the fake model, including a reload at every step; then the paid test.

**Result of step D** (built 2026-12-25; nothing was paid)

- **"New carousel" opens the start page**: the box for the idea in the chat, with files, number of slides, web search, template, colours, fonts, background, name, logo and photo; the templates and the last carousels in the middle. Every option can stay open. An empty carousel that was never used is taken again, so no empty ones pile up.
- **The words** stand in the middle, slide by slide, with the facts and sources beside them. Changes are saved while you type. A message in the chat asks for other words, and "yes, go on" approves them.
- **The looks**: each picture shows as soon as it is drawn. Pick one, ask for three more, or take the cover of one with the slides of another; with the buttons or in the chat.
- **The slides** fill up one by one. Until the carousel is finished there are no tools, only the pictures.
- **A reload finds the right step**, also with a typed message, options and files. One browser test does it at every step.
- **"Make a carousel about something else"** in a finished carousel changes nothing there. The chat offers a new one and takes the message along.
- **The designers can use** ready palettes, gradients, patterns, textures and decorations by name, your photo, and one part that runs through all slides (a line, a wave, or a decoration half on one slide and half on the next). That part is planned once and put on every slide by code, as linked copies: you change one, all change.
- **What you chose at the start is locked** in the finished carousel: colours, fonts, background, name, logo, photo.
- **Rules in code**: one pattern or texture per look, not stronger than 35%, and no background on which no words can be read.
- **Instructions to read before the paid test**: `prompts/design_agent.md` (version 13), `prompts/design_backgrounds.md` (new; sent only while the looks are planned, which keeps the main one within its length limit), `prompts/design_review.md` (version 9).
- Tested 2026-12-25: 144 of 144 browser tests in one run, 36 of 36 editor tests, all 1297 server tests (in groups; those that ran out of time while the computer was busy passed when repeated).

**Not known yet**
- All tests use a scripted model. Whether the slides become better or only busier shows only in the paid test.
- A ready gradient that glows in the accent colour is often refused, because words at its bright side cannot be read.

**The paid test, once, at the end** (I ask first; the OpenAI account needs credits again):

| What | Shows |
|---|---|
| One new carousel, the same idea as paid run 3 ($0.54) | Whether it is better or only busier. You see both side by side |
| About 15 requests in the chat on it: the ten of the backend plan, and five for the new tools | Does what was asked and nothing else |
| One slide drawn again on a carousel with your photo and a decoration | Your parts stay |

I propose a limit of **$1.50** for all three. The carousel is measured; what the requests cost is not known yet, so I report it after the first three.

### Phase 4: design, checks and export
- Fonts, palettes, backgrounds, brand and templates are **already built** (`carousel-design-tools-plan.md`, 2026-12-24). Left: the question "Only here / All slide titles" for sizes, and corners and line width for all slides. Text effects: shadow, outline, hollow; also for the agents.
- Checks while you edit: cut-off text, low contrast, too small, overlapping. Each has "Show" and, where code can do it, "Fix". "Fix in chat" costs money and says so.
- Export: PDF, ZIP and PNG, post text to edit and copy, picture descriptions, and the check of claims before it.

**Done when** you export a carousel that you would post. (The ten edit requests moved to the paid test of phase 3.)

**Result of phase 4** (built 2026-12-25; nothing was paid)

- **"Export" in the top bar** opens one window: PDF, ZIP or single pictures on the left, the text of the post and the picture descriptions on the right, each with "Copy". The files are named after the carousel.
- **The text of the post belongs to each version.** It is kept in the browser while you type and saved when you leave the field. Undo takes it back and says so, because the slides do not show it.
- **Words the facts do not support stop the export** (this rule is older). New: the window lists them with the reason, and for each one "show it", "It is right" or "Fix in chat"; one button accepts all. A name left over from a template is shown the same way.
- **"3 to check" in the top bar** replaces the warning about hard-to-read words. It finds text that is cut off, hard to read, too small, or lying over other text. "Fix" is offered only when the server tried the repair and it caused no new problem. "Leave it as it is" is remembered in this browser. Warnings do not stop the export.
- **"Only here / All slide titles"** appears under the bar after you change size, font or colour of a text that other slides have too. "All" is one step of its own, so one undo keeps the first change. The title of the first slide is separate.
- **Corners and lines of all slides**: two sliders in "Elements". Pills, circles and square corners stay.
- **Text effects by hand**: shadow, outline, hollow, in the bar of a text. "Copy style" takes them along. The agents do not use them yet.
- **A fault found and repaired in the PDF**: Apple's viewer (Mac, iPhone) drew dot patterns about five times too large and cut soft shadows off. Slides with a pattern or a shadow now go into the PDF as a picture of twice the size, with the words invisibly on top so that they can be selected and searched. All other slides are as before.

**Measured**: 1 false warning on 113 finished slides. Of 292 slides broken on purpose, 291 were found. Repairs were offered for all texts that were too small (73 of 73) or cut off (73 of 73), for 71 of 73 that hung over the edge, and for 26 of 73 that were far too large.

**Tested**: 151 of 151 browser tests in one run (the 7 of the export again after the last change), 36 of 36 editor tests, all 1314 server tests (23 ran out of time while other work filled the computer, and passed when repeated).

**Not known yet**
- Whether LinkedIn draws the PDF as we do. Only a real upload shows it.
- The check of the words was tested without a model. In real use an export with changed words asks the model, which costs a little.
- Text effects for the agents wait until after the paid test of phase 3, because they change the instructions tested there.

### Phase 5: production
- Login, users and database come with **phase 4 of the backend plan**. This app then gets the user from Naplinc and opens from its "Carousel Maker" page, which is empty today.
- Clear messages for: no connection, no credits, server restarting, session ended.
- Keyboard use, screen readers, Safari and Firefox, error reports, load time, a security check of the frame and uploads.
- The old backend `carouse_maker_backend` is switched off only after your yes.

- Everything of 5.8 and 5.9 is stored per user in the database, with daily backups. The carousels of the test time are taken over.

**Done when** a user edits on one computer and goes on at another, two users work at the same time without seeing each other's data, a backup was restored once as a test, and a full day of real use gives no lost edit.

## 8. Tests

| Test | What it proves |
|---|---|
| Move and resize on every kind of part, also in turned boxes and drawings | The position is right |
| Random series of edits, then undo everything | The design is exactly as before |
| Canvas picture against export picture | What you see is what you get |
| Slow network, no network, lost answer, two tabs, tab closed during an edit, server restarted | No lost or doubled edit |
| Whole way with the fake model, with a reload at each step | The chat can always go on |
| The live chat compared with the same one loaded again; two conversations in one carousel; switching during a run; deleting one | Same content, no mixing, nothing lost, slides unchanged |
| The same wish by hand and in the chat, for every design tool | The agents can do what you can do, with the same result |
| Hand work first, then the agent on the same slide: colours, words, photo, background, linked parts | Nothing you made is lost, and nothing you ask for is refused |
| Chat on a carousel made from a template without the AI | All three ways of making a carousel work together |
| Your own 30 minutes at the end of each phase | It feels right; no test can tell us that |

## 9. Risks

| Risk | Answer |
|---|---|
| Free moving makes slides messy | Snapping to the style sheet, live checks, "Back to its place" |
| An agent builds a slide in a way we did not expect | The test in phase 1 runs over all saved carousels and templates; new ones are added |
| Scaling a box with everything in it gives odd results | One operation in one place, one undo step, tested on all templates |
| Edits by hand and by the agent collide | Locks per field, your edit wins, both can be undone |
| With more tools, Luna chooses the wrong one or decorates too much | Few tools with clear names, a rule when not to use them, and the comparison with paid run 3. If it is not better, new carousels go back to the old instructions and only the chat keeps the tools |
| Longer instructions make every message more expensive | Names instead of descriptions, 20 palettes instead of 60; I measure the length before and after |
| "Your wish beats a lock" goes too far | Only with words quoted from your message; the answer names what was replaced; Undo |
| Moving code out of the frontend breaks the panels | First move it, run all browser tests, then give it to the agents |
| The build of the frontend depends on the `carousel_BE` folder | Accepted; it is what keeps canvas and export equal. Tested in a build |
| This app and the visual builder grow apart | Accepted when `carousel_BE` was separated; fixes are not copied by themselves |

**Not in this plan:** several people in one carousel at the same time, posting to LinkedIn, animation, other slide sizes than 1080 × 1350, dragging on a phone.

## 10. Decisions for the owner

*The plan was approved with recommendations 1 to 6 on 2026-12-24. 7 to 9 were approved on 2026-12-25 as recommended.*

| # | Question | My recommendation |
|---|---|---|
| 1 | Where does the app live? | **Decided: `carousel_maker_frontend`** |
| 2 | What does dragging do? | Always move freely; neighbours stay |
| 3 | Where is the chat, and where the Slide Inspector? | **Decided:** chat always on the right. Quick changes in the bar above the slide, the rest in "Part" on the left |
| 4 | Editing while a **new** carousel is being made? | No; the finished run would overwrite it. During chat changes, yes |
| 5 | What comes first, chat or canvas? | Canvas: it is the riskiest and costs nothing to test |
| 6 | Is "extract boundaries" = stretching the edges of a part? | **Confirmed**, for example the box around a text |
| 7 | *(new, 2026-12-25)* May a wish in the chat change what you made by hand? | Yes, when your message asks for exactly that. Otherwise it stays |
| 8 | *(new)* May the agents use patterns and decorations by themselves in new carousels? | Yes, with restraint: at most one pattern per look, and one look may be plain |
| 9 | *(new)* Phase 3 at once or step by step? | In the order A, B, C, D, with a look by you after B and before the paid test |
