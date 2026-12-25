# Carousel maker: the plan in 4 phases

*Written 2026-12-23 from a reading of the code in `carousel_BE/`. Status: approved 2026-12-23. Phase 1 is built on the branch `carousel/phase-1` and had two real runs of one idea ($0.17 together, 10 of 10 checks each). PDF reading and sharper writing rules came after them and had three more runs. Phase 2 is built on the branch `carousel/phase-2` and had two real runs of the steps carousel (C2; $0.50 of $2, 15 of 15 checks each). Its "done when" is still open: the slides are complete and consistent, but the drawings are not good enough. Phase 3 is built on the branch `carousel/phase-3` (2026-12-24), three paid runs of the steps carousel (C2; $1.44 of $1.50). The first showed grey lines and plain boxes; after four corrections (see "After the first paid run") the second has real objects with sample words. Its layout slips and the lost connection are answered under "After the second paid run"; the third run could not finish (no credits), so its final review is still untried.*

*Open in phase 2: real sample words from the content agent for drawn documents and forms; empty boxes and grey bars blocked; labels across the edge of a box blocked; step numbers placed by code; a bolder cover; then the runs C2, C8, C4 and C6.*

*Open in phase 3: its "done when" needs paid runs (the same idea in all four ways of 3.3, a combined carousel you look at, the ten edit requests with the real model) after you have read the new prompts; the visual builder's canvas (section 6, item 9). A post text changed in chat is not claim-checked.*

## 1. The goal

A person gives an idea, notes or a link. They get a finished carousel that they would post: true, well written, with slides that clearly belong together. They can change anything afterwards.

It must work **with a template and without one**. Templates are a source of looks. The agent never depends on them.

**We call it done when**
- the owner scores a test set of 10 carousels at **4.0 of 5 or higher**, and would post at least 7 of them (single posts were last scored at 3.03);
- no carousel has cut-off text, a missing slide, an invented number or another person's name;
- a run survives a server restart, one failed slide and an unavailable template index.

## 2. Where we are

| Today | Problem for carousels |
|---|---|
| The two-agent system makes **single posts only** (`graph/runs.ts` refuses a carousel) | Carousels still use the old engine |
| The old engine is a fixed chain of steps | No conversation between writer and designer; its fixer cannot see why a page is weak |
| The content agent writes **one page** (one headline, at most 16 texts) | No storyline, nothing says what each slide is for |
| The agents **cannot search the web**. They read only what the user gives | A bare idea gives a thin carousel |
| `design_agent.md` allows two fonts, Outfit and JetBrains Mono | We have 83 font folders and 4 font jobs that it never uses |
| Slide consistency = a check that font sizes are equal per role | Colours, positions, footer and drawing style are not held together |
| 16 templates and their search work | No agent uses them |
| Export gives one PNG per page | LinkedIn carousels are uploaded as a PDF |
| `chat_agent.md` says code draws the footer | The design agent has drawn its own footer since 2026-12-22, so chat editing follows a wrong rule |
| Nothing in `carousel_BE/` is committed to git | One mistake could lose it all |

What we **keep**, because it works: the design JSON, HTML → design converter, page measuring, checks, claim check, versions and undo, page operations (add, move, duplicate, delete), the agents' conversation loop, Langfuse tracing, templates and their index.

## 3. How it will work

```mermaid
flowchart TD
  A[Idea, notes or link] --> B[Content agent plans<br/>what it needs to know]
  B --> R1[Search 1] & R2[Search 2] & R3[Search 3]
  R1 & R2 & R3 --> F[One fact sheet]
  F --> S[Storyline: one message per slide]
  S --> U1{You approve the words}
  U1 --> L[Design agent plans 3 looks<br/>own design, template or a mix]
  L --> D1[Look 1<br/>cover + 1 slide] & D2[Look 2<br/>cover + 1 slide] & D3[Look 3<br/>cover + 1 slide]
  D1 & D2 & D3 --> U2{You pick one}
  U2 --> G[Style sheet is locked]
  G --> P1[Slide 3] & P2[Slide 4] & P3[Slide 5 ...]
  P1 & P2 & P3 --> W[Designer looks at all slides together<br/>and repairs the weak ones]
  W --> X[Checks, claim check, save]
  X --> E[Edit in chat, export PDF and PNG]
```

### 3.1 Parallel search that stays consistent
The risk of parallel research is that slide 3 says 40% and slide 5 says 45%. So:

1. The content agent first lists what it does not know, as **up to 4 different questions**.
2. The questions are searched **at the same time**. Each search returns findings with the exact quote, the link and the date.
3. Everything goes into **one fact sheet**. Code merges repeats and marks findings that disagree. The content agent chooses one, and says so.
4. The storyline is written **after** the research, from that one sheet. No slide does its own research.
5. If the designer later needs one more fact, the content agent adds it to the same sheet, so every slide sees it.

Order of trust: the user's own words, then their links and files, then the web. The user sees the sources before approving. When the user's notes are already enough, there is no search.

### 3.2 What keeps the slides together: the style sheet
Each look has one style sheet, saved with the carousel. **Slides are drawn from it, never from memory.**

| Locked by code on every slide | Free on each slide |
|---|---|
| Colours (theme) and the 4 font jobs | Which layout from the sheet is used |
| Text size for each job (title, body, label) | The drawing or picture that explains this slide |
| Margins, title position, footer and swipe sign | Which words are marked |
| Drawing style: line width, corners, icon set, picture style | How open space is used |
| One background family (for example: 2 allowed backgrounds) | Which of the allowed backgrounds |

- A sheet has **2 to 4 slide layouts**, plus a cover and a closing slide, which may be bolder. Without them, every slide would look the same, which is boring.
- Slides are drawn in parallel. Each receives the sheet, the pictures of the cover and first content slide, and the whole storyline.
- Then **one designer sees all slides in one picture** and repairs what does not fit. Parallel drawing alone cannot give consistency; this last look does.

### 3.3 Templates and own design
There are four ways to make a look. The agent chooses for each carousel:

| Way | What happens | When |
|---|---|---|
| **Own design** | The agent invents the whole style sheet | **Always at least one of the three** |
| **Template** | Its slides are filled with the new words | Content shape and text lengths fit |
| **Template look, own slides** | Style sheet from the template, plus new slides it does not have | Good look, but a slide type is missing |
| **Combine several designs** | The best parts of 2 or 3 templates and the agent's own ideas become one new design | No single template fits, or a mix is stronger |

**How combining works.** Example: the type and calm page of *Beige Line Art*, the chart slide of *Navy Data Charts*, and a cover idea of the agent's own.

1. **One design leads.** It gives the style sheet: colours, fonts, sizes, margins, footer, drawing style. It can be a template or the agent's own.
2. **The others lend parts, not their look:** a slide layout, a cover idea, a chart, a shape, a way to mark words. At most 2 lenders, so the result stays one design.
3. **Every borrowed part is redrawn in the leader's style.** Colours and fonts change by themselves, because templates use theme names and not fixed colours. The agent adapts sizes, margins, corners, line width and footer.
4. The style sheet notes what came from where and why. This helps the final review, chat editing and our testing.
5. The same checks apply. If a borrowed slide still looks foreign beside the others, the designer redraws it.

You can combine too: **"the cover of look 1 with the slides of look 3"**. The look you name for the slides leads, and the cover is redrawn to match it.

- The designer looks through the templates for every carousel, for ideas, parts and whole looks; code sends it back when it plans without looking. A weak match is not filled, but may still give an idea.
- The user can say "only templates", "no templates" or name one.
- If the index is down, the agent makes three own designs and the run goes on.
- Recently used looks are avoided, so one person's carousels do not all look alike.
- A template always gets the user's name and handle. A carousel that still shows "Naplinc" for another user is blocked.

## 4. The phases

Every phase ends with something you can look at. Tests with the fake model cost nothing. Paid runs use luna only, and I ask before each one.

### Phase 1: clean base, research and storyline

**Remove the old way**
- The old engine: `graph/branch.ts`, most of `graph/graph.ts`, and the nodes `brief`, `facts`, `concepts`, `design`, `designPage`, `buildCarousel`, `fix`, `pickLibraryNode`. About 1,800 lines, plus their tests. Small helpers the two agents use (theme text, wireframe clipping, tags) move to the team folder first.
- The `engine` switch and single posts. The visual builder keeps making those.
- 10 prompts: `brief`, `facts`, `concepts`, `design`, `design_page`, `carousel`, `fix`, `revise`, `fallback`, `library_import`. The library package and its import script go too, since templates replace them.
- Kept: smart-block **drawing** code, because the shared design JSON needs it. The agents no longer get blocks. `restyle.md` and the skill `social-post-design` were removed in phase 3.
- Old docs and reports about single posts.

**Build**
- Words in slides: each slide has a job (cover, point, comparison, data, story, closing), one message, its texts, its facts and what can be shown. Text limits are per slide.
- `research` tool: parallel search as in 3.1, with OpenAI's web search on the existing key. **First check: does luna support it?** If not, we choose another search service. Pages found by search may be opened; links written *inside* a page may not. The protection against private addresses stays.
- Reading a PDF or text file the user uploads.
- `content_agent.md` rewritten for carousels (section 5).
- Storyline checks: the cover makes a promise and does not give the answers away, no slide repeats another, each slide has one message, the closing keeps the promise.
- Slide limit from 8 to 10; default 7.

**Done when** an idea gives an approved storyline with sources, all tests pass, and a search finds no trace of the old engine. *From here until phase 2 is ready, this backend cannot draw a carousel.*

### Phase 2: the agent makes a whole carousel by itself

No templates in this phase, on purpose. It proves the agent can stand alone.

- Style sheet: format, saving, and the code that enforces it.
- Three looks, each drawn as **cover + one content slide**. This costs far less than three full carousels, and shows enough to choose.
- After the pick: the other slides in parallel, up to 3 at a time. A failed slide is tried again alone. If it still fails, the user is told; a slide never disappears silently.
- `see_carousel`: all slides in one picture, for the designer's final review, then repairs of single slides.
- Consistency checks from the style sheet, replacing today's "same sizes everywhere" check, which would wrongly refuse a sheet with several layouts.
- All fonts from the catalogue, in the 4 jobs. The agent picks from a short list that suits the mood.
- Pictures in one style across slides. Today's limit is 2 per run; new limit 3 per carousel.
- `design_agent.md` rewritten, and the skill `carousel-design`.
- Works again after a restart, at any step.

**Done when** 4 different carousels (steps, comparison, story, data) come out complete and consistent. You look at them before phase 3.

### Phase 3: templates, editing and export

**Templates**
- `find_templates` tool for the designer, and filling a template by slot with the length limits of each slot. Text too long: ask the content agent for shorter words, never shrink the type.
- Own slides in a template's look.
- **Combining:** a `read_template` tool shows the designer the pictures and HTML of single slides, so it can borrow a part. The leader and lenders are saved in the style sheet.
- The template search also finds **single slides** ("a slide that compares two numbers"), not only whole templates. Today it finds whole templates only, so each slide gets its own entry in the index.
- Mixing looks after seeing them ("cover of 1, slides of 3").
- User choices: template or not, their colours, fonts, name, handle and logo. There is no place for a logo today.
- Gaps in the set: `sky-dot-counts` (data) and `forest-paired-cards` (comparison) were added on 2026-12-24, 18 templates now. The rest waits until we see what the agent really asks for.

**Editing in chat**
- "Make slide 4 shorter", "add a slide about price", "swap 3 and 5", "change the colour everywhere". One-slide changes stay on that slide; style changes go through the style sheet to all slides.
- `restyle` becomes: same words, new style sheet. `chat_agent.md` is rewritten with the right footer rule, and `restyle.md` and `social-post-design` are removed.
- Redo one slide without touching the others. What the user edited by hand stays.

**Export**
- **PDF** for LinkedIn, all pages the same size and under 10 MB. PNGs in a ZIP for Instagram.
- The post text to go with the carousel, and a description of each slide for blind readers.

**Done when** the same idea works in all four ways of 3.3, a combined carousel looks like one design to you, and ten typical edit requests do what was asked and nothing else.

**The designer's loop** (added 2026-12-24)
- Why: in the paid runs of phase 2 the designer repaired what code measured, never asked whether its idea worked, and judged its own work.
- Goals per slide, an expectation for every change, "did it happen?" before the measurements, and a record of what was tried.
- A second designer looks at every look, every slide and the finished carousel at full size. This closes "a separate reviewer who sees every slide at full size" from phase 2.

**After the first paid run** (2026-12-24)
- Sample words: the content agent writes what stands on the things in the pictures (texts of the kind `example`), and is asked once when slides have none.
- Bars or lines in place of writing block a slide while it is made (check `bareLines`); in chat edits they are a warning. Lines on tilted paper are not measured: the second designer has to see them.
- The second designer first names what each drawing is and holds each slide against finished slides of a template. A placeholder, or a slide weaker than the reference, is always a finding.
- What makes a template itself (`agentNotes.keep`) is shown with every picture of a look it leads, and the second designer looks for it.
- A connection lost in the middle of an answer is tried again; it used to end the run.

**After the second paid run** (2026-12-24; the third run tried it, but the OpenAI account ran out of credits before the final review: step numbers and the cover title came out right, slides 5 to 7 were never reviewed; content is pushed onto the lower edge of its sheet to satisfy the fill check). Mostly prompts (`design_agent` v11, `design_review` v7, `art-direction` v6, `title-types` v3, `carousel-design` v4):
- A filled band behind marked words only in a title of one line: our own example in `art-direction` showed it in the middle of three tight lines. At least 40px between a title and what follows. Not blocked by code; the second designer reports it as P0.
- The step number once per slide, as "Step 1", in a small label above the title, the same on every step slide. A template that leads the look keeps its own way. The final review compares them first.
- Heights are worked out before a slide is drawn, and the last five steps are kept for the second designer.
- After the third run (`design_agent` v12, `content_agent` v11, `design_review` v8): what is in a box ends 40px above its edge, one text per table cell, the closing title is a `headline` like the others. The fill check allows 72px instead of 48, because words were pushed onto the edge of their box to reach it.
- In code: no credits on the OpenAI account stops the run with a clear message (status `stopped`); it can be continued from the last saved step. It used to go on and end as "done".
- In code: a lost connection is waited out for up to 3 minutes, without using up tries or the designer's time; example words no longer count as invented numbers in the scenario check.

### Phase 4: quality test and production

**Quality**
- Test set of 10 carousels: steps, list, comparison, story, data, myths, case study, opinion, a long article, and a bare idea. Some use one template, some combine several, some use none.
- You score them; I report cost, time, errors and how often each of the four ways was chosen. Then I fix the biggest weaknesses and we run once more.

**Production**
- **Users.** Today there is one brand file for everybody, no login, and files on one computer. Needed: the Naplinc backend calls this one with a secret key and a user id; each user has their own brand, projects and files; no user can open another's.
- Saving in the real database and file storage. The code already has one storage interface, so this is a second version of it.
- **Everything a user does is saved per user and is there when they come back, also on another computer** (added 2026-12-24; details in `carousel-frontend-plan.md`, 5.8):
  - carousels with every version, undo and redo, and when they were last edited; today the list only knows when they were created;
  - several conversations per carousel, each with its messages, the agents' thinking, tools, answers and changes, and runs that are still going (5.9 there);
  - words changed before "Approve", which are lost on a reload today;
  - style sheet, slide information and post text as part of each version, so undo and restore bring back all of them together;
  - the user's pictures, palettes and name or logo, for use in new carousels;
  - a bin for 30 days, daily backups, and old versions thinned out.
  The parts that need no login are built earlier, with phases 1 to 4 of the frontend plan.
- A queue with a limit on runs at once, limits per user, a cost cap per carousel, and a stop button that really stops.
- Clear messages when OpenAI, search or Qdrant fails. Tries again where that helps.
- Alerts on failures, cost and slow runs, in Langfuse, in a project separate from the visual builder's.
- Security review of links, uploads and instructions hidden in web pages; the open `npm audit` warnings.
- Automatic tests on every change, a deployment guide, backups, and docs that match the code.

**Done when** section 1 is met and two different users work at the same time without seeing each other's data, and a user can go on with a carousel on another computer.

## 5. The prompts

19 prompts today, 9 after phase 1, **8 at the end**: `content_agent`, `design_agent`, `chat_agent`, `claim_check`, `claim_check_words`, `design_review`, `image_brief`, and a new small `research`. Skills kept: `art-direction`, `middle-types`, `title-types`, `footer-types`, `design-review`, and a new `carousel-design`.

| Prompt | Out | In |
|---|---|---|
| `content_agent` | "one post", "one picture of 1080×1350", 25 to 50 words for the whole post, "you cannot search the web" | Storyline, one message per slide, a cover that makes people swipe, planning the research, words per slide |
| `design_agent` | Single page thinking, "Outfit and JetBrains Mono", exact pixel recipes for one poster | Style sheet, layouts, cover against content slides, own design, templates and how to combine them, looking at all slides together |
| `chat_agent` | Footer drawn by code, one-page advice | One slide or all slides, slide operations, style sheet |

Rules for all of them:
- **Every rule stands in one place.** Numbers come from the code's constants, so prompt and check cannot disagree.
- The main prompt holds who the agent is and what never changes. What a step needs (plan looks, draw slide, review all) comes with that step's message. Shorter prompts are followed better and cost less.
- A test fails when a prompt mentions something removed, such as blocks or single posts.
- You read the new text before the first paid run.

## 6. Things you did not mention, now in the plan

1. PDF export (LinkedIn needs it) and the post text. *Phase 3*
2. A logo place, and the user's own brand. *Phases 3 and 4*
3. Repairing one slide without redoing all. *Phases 2 and 3*
4. Keeping the user's hand edits when the agent changes something. *Phase 3*
5. Looks that do not repeat from one carousel to the next. *Phase 3*
6. More than one user: today everybody would share one brand. *Phase 4*
7. Hidden instructions in web pages, a new risk once the agent searches. *Phases 1 and 4*
8. **Languages.** Our font files hold Latin letters only. Sinhala, Tamil or Arabic would fall back to a computer font and look wrong. Version 1 is for Latin languages and says so clearly; others are a separate step.
9. The visual builder's canvas must learn `fonts` and 10 slides before it can open these carousels. *Phase 3*

**Not in this plan:** a new editor screen, posting straight to LinkedIn, moving slides or video, and new languages. Phases 1 to 3 are tested in the visual builder's existing screen.

## 7. Cost

These are estimates. The only measured numbers are for single posts: $0.12 to $0.20 for three finished designs.

| For one 7-slide carousel | Estimate |
|---|---|
| Research, up to 4 searches ($0.01 each, plus reading) | $0.04 to $0.06 |
| Words | $0.02 to $0.03 |
| Three looks, 2 slides each | $0.10 to $0.18 |
| Other 5 slides and the final review | $0.08 to $0.15 |
| **Total without pictures** | **about $0.25 to $0.40** |
| Each generated picture | $0.06 |

Hard stop per carousel: **$1.00** (today $2.50).

Paid tests: phase 1 $0.30, phase 2 $2, phase 3 $1.50, phase 4 $4 for one round. **At most $8 together.**

## 8. Risks

| Risk | Answer |
|---|---|
| Slides drawn in parallel do not match | Style sheet enforced by code, two example slides, one final look at all |
| Everything matches but is boring | 2 to 4 layouts, a free main drawing on each slide, a bolder cover |
| A combined design looks like pieces glued together | One design leads, at most 2 lend, every part is redrawn in the leader's style, and all slides are reviewed together |
| Every carousel becomes a filled template | At least one own design each time; we count how often templates are used |
| Luna is not strong enough for beautiful design | We see it at the end of phase 2, before templates hide it. Templates then carry more weight |
| Weak or false facts from the web | Exact quotes, links, claim check, and you approve the words |
| Too slow | Search, looks and slides run in parallel; the first slides are shown while the rest is made |
| Removing the old engine breaks shared code | Commit first, move helpers first, all tests after each step. The visual builder keeps the original |

## 9. Decisions for the owner

| # | Question | My recommendation |
|---|---|---|
| 1 | Commit `carousel_BE/` before we delete anything? | **Yes, it is the first step** |
| 2 | How many slides? | Default 7, from 4 to 10 |
| 3 | When to search the web? | By itself when the notes are too thin, with an off switch |
| 4 | What to show before the pick? | Cover + one slide of three looks |
| 5 | Remove single posts from this backend? | Yes, the visual builder makes them |
| 6 | Which screen for customers? | Naplinc's own, planned separately after phase 3 |
| 7 | Test budget | At most $8, and I ask before every paid run |
