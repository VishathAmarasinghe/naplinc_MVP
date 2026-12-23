# Build plan: two agents that talk to each other

*Written 2026-12-21. Status: the design is approved, and so are about $0.50 of smoke runs for phases 1 to 3. The Langfuse work is committed (`e73afe1`, branch `vb/langfuse-tracing`). Sections A10 (prompts), A11 (design quality), A12 (what your sample posts teach us) and B8 (tracing) were added afterwards. **Phase 0 is built. Phase 1 is built and tested with the fake and the real model (2026-12-21). Phase 2 is built and tested with the fake model; its first paid run waits for the owner to read the two texts.***

Part A explains the design in plain words. Part B maps it onto LangGraph. Part C is the build, phase by phase. Part D is the test that decides whether we keep it.

---

# Part A: the design

## 1. Goal

Replace today's fixed chain of nine separate AI calls with **two agents that remember, reason and talk to each other**.

| Problem today (measured) | What changes |
|---|---|
| Each AI call starts with no memory. The self-review's criticism never reaches the step that fixes the page. | One designer keeps its whole conversation: what it drew, what it saw, what it tried. |
| When a page has too little content, nobody can ask for more. The designer stretches boxes or leaves a hole. | The designer asks the content agent and explains the problem. |
| Code picks the "better" page by counting errors. It once kept a page with 644px empty over one with 100px empty. | The designer decides by looking. Code only blocks pages that are really broken. |
| Average blind score is 3.03 of 5; the target is 4.0. | This is what the test in Part D measures. |

The number of check errors hardly follows quality (correlation 0.09 over the scored single posts). That is why most checks become information for the designer instead of a pass or fail.

**This plan does not promise 4.0.** A better structure may help, or the model may be the limit. The test separates the two.

## 2. The team

| | Content agent | Design agent |
|---|---|---|
| **Owns** | Words and facts | Layout and visuals |
| **May suggest** | Where a text should go, what should stand out | Different or shorter words |
| **May not** | Change the design | Change the approved words by itself |

**Code** is the third part, and it is not an AI. It handles approvals, limits, saving, versions and hard rules.

There is no orchestrator agent and no separate judge. The designer reviews its own work by looking at it. One small AI check stays: the existing claim check, which asks whether the words are backed by the facts. It judges words only, never the design.

## 3. The flow

```mermaid
flowchart TD
  A[Your idea, notes or link] --> B[Content agent<br/>reads, finds facts, writes the words]
  B -->|something is missing| Q[Asks you a question]
  Q --> B
  B --> C[You approve or change the words]
  C -->|please change this| B
  C --> D[Design agent<br/>plans 3 different directions]
  D --> E1[Draft 1] & E2[Draft 2] & E3[Draft 3]
  E1 & E2 & E3 <-->|talk| F[Content agent]
  E1 & E2 & E3 --> G[You pick one]
  G -->|three more| D
  G --> H[Design agent polishes the one you picked]
  H <-->|talk| F
  H -->|only you can answer| Q2[Asks you a question]
  Q2 --> H
  H --> I[Saved]
```

- The three drafts run at the same time. Each has **its own copy** of the designer's conversation, the content agent's conversation and the words, so one draft cannot disturb another. The copy you pick continues; the others stay on disk.
- **Agents ask you questions only before the drafts and after you pick.** Three drafts asking at once would be confusing. If a draft needs something only you know, the content agent says so, the designer works without it, and the question is asked after you pick.

## 4. How they talk

They write **full messages in normal language**, like colleagues. A message is not a form with fields.

**What a good message contains** (in both agents' prompts, with examples):
1. What I am working on and what I see.
2. What the problem is.
3. What I already tried, or why I chose this.
4. What I need, with the limits ("room for about 6 words per line").
5. My own suggestion, if I have one.

**Example, designer to content agent:**
> I built a split layout with one account on each side. The middle is the problem: 488px is empty, and both sides look the same, so the idea of "different" is lost. I tried bigger dots, but it still feels empty. I think each side needs a real example. Can you give me 2 or 3 account types? There is room for about 6 words per line.

**Example, content agent to designer:**
> I see it: "Account A" and "Account B" say nothing. Use "Email", "Bank" and "Shopping". They are everyday examples, not claims, so they are safe. Put Email first, most people recognise it. I would not add a line under each; the names are enough.

### What code adds to every message
Even a good agent forgets details, so code always attaches the basics:

| Message | Attached by code |
|---|---|
| Content agent → designer | Your original request · the current words with their facts · what changed since the last message |
| Designer → content agent | Your original request · the current words · the latest screenshot · which words are not on the page yet · measured empty areas |

The designer can also attach the HTML of named parts when it helps.

### Rules
- **Talk freely, save properly.** The final words are always saved with `save_copy`, so code can check them and show you what changed. Words that appear only in a message are not approved words.
- **They may disagree.** The content agent can say no and propose something better. If they still disagree, the owner of that area decides (words: content agent; layout: designer).
- **At most 3 conversations per design** (draft and polish together). The test tells us whether 3 is right.
- **A very short message is sent back once** with "explain the situation, what you tried and what you need". This protects against the thin messages you were worried about.

### What each agent remembers
Each agent keeps its own work history. The **messages between them are in both histories**. We do not put everything in one shared history: the designer's HTML and screenshots would fill the content agent's memory with things it does not need, and cost more on every step.

## 5. Tools

### Content agent
| Tool | What it does | What code checks |
|---|---|---|
| `read_source` | Reads a link or a saved source | The existing safe fetcher (blocks private addresses) |
| `save_facts` | Saves facts with their exact quotes | The quote is really in the source; numbers match the quote. Rejected facts come back with the reason |
| `save_copy` | Saves the words: headline, items, small texts, call to action, which belong together, what matters most, and **what could be shown as a picture** (A12) | Limits, required terms, numbers backed by facts, claim check on new words |
| `ask_user` | Asks you one question | At most 2 before the drafts, 1 during polish |
| `message_designer` | Sends a message; the designer continues | Not too short |

### Design agent
| Tool | What it does | What it gives back |
|---|---|---|
| `plan_directions` | Plans three different directions, each with its post type and main visual (A12; used once, before the drafts) | Refused if they are too similar (existing rules) |
| `draw_page` | Draws a whole page as HTML; at most 3 times per draft | Screenshot + measurements + part list |
| `edit_page` | Changes parts of the page, or redraws one drawing | Screenshot + measurements, and a close-up of a redrawn drawing |
| `go_back` | Returns to an earlier version | Screenshot of that version |
| `find_icon` | Searches icons by meaning | Up to 3 real icon names |
| `make_picture` | Makes one picture | The picture; at most 2 per run, shared by all drafts |
| `message_content` | Sends a message to the content agent | The reply |
| `submit_design` | Says "I am finished" | Accepted, or refused with the reason |

There is **no review tool**. A screenshot comes back after every change without asking.

## 6. How the designer reviews its own work

After every screenshot the designer must look before it acts. `draw_page` (from the second time), `edit_page` and `submit_design` start with a text field, `review`, which it fills in first: *what I see, what is wrong, what I will do about it and why*. It is written reasoning, not a separate judge, and it stays in the conversation, so nothing gets lost.

The prompt gives it a checklist for every look:
1. Does a stranger understand the message in two seconds, on a phone?
2. Is the meaning right? A number needs its subject and its direction ("38% **shorter**", not "38%").
3. Is there one clear focus?
4. Do the background, the main visual and the type look **designed**, or just placed? If I cover the words, does the main visual still say something about the topic? (sections 11 and 12)
5. Is there an empty area without a reason? Is it a **layout** problem (fix it) or a **content** problem (ask the content agent)?
6. Does it look like a template?
7. Would a demanding designer post it as it is?

Point 2 comes from your scoring notes: pages that passed every check but said the wrong thing. No step looks for that today.

## 7. What code blocks, and what it only reports

**Blocked: `submit_design` is refused**
- cut-off or overflowing text, text over text, a line through words, content in the footer or outside the margin, a squashed part (`overflow`, `overlap`, `groupOverlap`, `lineThrough`, `footerClear`, `margin`, `squashed`)
- unreadable text: too small, or too little contrast (`textSize`, `contrast`)
- broken parts (`schema`, over the size limit, `emptyRows`)
- words that are not in the approved words, or approved words that are missing
- a claim the facts do not support

**Reported as information only**
- empty space, gaps, hollow panels, size differences, line breaks, alignment and the rest

One extra rule: if a gap is larger than 343px (today's `LARGEST_GAP_ERROR_PX`), the first submit comes back once: "488px is empty here. Fix it, or say why it is deliberate." The designer can then submit again with its reason.

**How code compares words.** Every text on the page must be part of an approved text, and every required approved text must be on the page. A long text may be split into parts. The designer may add small labels of up to 3 words without numbers ("Before", "After"); they are listed for you at the end.

## 8. When the words change during design

| Change | What happens |
|---|---|
| Shorter or reworded, same meaning, same facts | Continues. Shown to you at the end as "words changed" |
| New information from your source | Must be a saved fact with a quote. Shown to you at the end, marked "new" |
| New information that is not in your source | Not allowed. The content agent says so, or asks you after you pick |

## 9. Limits and stopping

| Limit | Value |
|---|---|
| Content agent, first part | 8 steps |
| Content agent, answering one message | 4 steps |
| Each draft | 10 steps, at most 3 full draws |
| Polish | 8 steps |
| Conversations per design | 3 |
| Time per draft | 2 minutes, then "finish now" (4 minutes until phase 4; see Part D, section 5) |
| Cost per run | $1.00 (unchanged) |

At a limit, code takes the last version with nothing blocked. If there is none, it takes the version with the fewest blocked problems and marks it `needs_fix`, as today. A draft that fails never stops the other two.

These numbers are starting points. They are constants in one file and the test will correct them.

## 10. The prompts

All prompts for the two agents are written new. The model for them is the owner's `system_prompt_example.txt`: a clear role, a real creative process, and a high bar for quality.

### What we take from the example
- The role: an experienced art director, not a template filler.
- **Understand first, design second**: subject, audience, message, feeling, best visual opportunity.
- Three really different ideas, then choose. Here this is `plan_directions`, and you do the choosing.
- The idea decides the layout. One strong main visual that says something about the content.
- Type as part of the artwork; colour with a reason; empty space on purpose.
- A strict critique before finishing. Here it happens after every screenshot, on the real picture. The example can only ask the model to imagine the result.

### What we must change
| The example says | We use | Why |
|---|---|---|
| Return only the HTML | Tools, a written review and messages | Our agent works in steps |
| Fonts: Anton, Lora, Montserrat and others | The brand fonts (Outfit, JetBrains Mono) | The others are not installed |
| Invent a palette, plain hex colours | The brand's three themes (`night`, `light`, `accent`) | Posts must look like the brand |
| Its own size ranges | The brand type scale, minimum 22px | Code checks these sizes |
| The model writes the headline and shortens the text | The approved words only; for other words, ask the content agent | You approved the words |
| No SVG `marker` | Allowed | Our converter supports it, and arrows need it |
| The same warnings in sections 4, 13 and 14 | Each rule once | Repeated and competing rules are followed less well, and cost money on every step |
| Rich custom SVG illustration | See the next point | Our rule today is stricter |

**Illustrations (decided).** Today's prompt allows only simple diagrams and forbids drawn pictures. The example wants detailed vector artwork. We go in between:
- **Draw in SVG:** ideas shown with structure and shape, such as a block splitting into parts, an exploded view, layers, paths, a building-like structure, big geometric type.
- **Build in HTML:** simple product-style panels, such as a chat, a form, a list with states or a code window, with real words in them (A12). Today's prompt forbids drawing devices; a plain panel is now allowed.
- **Use `make_picture`:** people, hands, faces, food, rooms, real objects. The current rule against drawing these stays.

**One warning from our own scores.** When phase P2 gave the designer more creative freedom, the average went *down*, from 3.19 to 2.81. After P3, which among other things brought the sizing and gap rules back, it was 3.03. So inspiration alone is not enough: the new prompt has the art direction **and** the exact layout rules.

### The files
| File | Contains | Used by |
|---|---|---|
| `skills/art-direction/SKILL.md` (new) | Taste: ideas, main visual, composition, type, colour, illustration, what to avoid | Design agent |
| `prompts/design_agent.md` (new) | Role, way of working, looking at the page, talking, hard rules | Design agent |
| `prompts/content_agent.md` (new) | Role, finding the message, writing for a picture, facts, talking | Content agent |
| Tool descriptions and tool answers | When to use a tool; what an error means and what to do next | Both |

The tool texts are prompts too: the agent reads them on every step, so they are written with the same care.

**Not touched:** all prompts of today's system. The test must compare against today's system as it is. They are removed or rewritten in phases 5 and 6.

### Structure of `design_agent.md`
1. **Role and goal**, in a few lines.
2. **The team:** you own the layout, the content agent owns the words, the user decides.
3. **How you work:** understand → idea → plan the space with numbers → draw → look → improve or ask → submit.
4. **How you look at your page:** the seven questions of section 6, and "is this a layout problem or a content problem?"
5. **How you talk:** the five points of section 4, with one good and one bad example.
6. **Art direction:** the skill above.
7. **Hard rules:** canvas, safe area, type scale, colours, allowed HTML and SVG, and words. Only what code checks, with the reason for each rule.
8. **When to stop.**

### Structure of `content_agent.md`
1. **Role and goal:** find what makes this post worth stopping for.
2. **The team:** as above.
3. **How you work:** read → facts with quotes → find the message → write → check → hand over.
4. **Writing for a picture:** few words, one idea, numbers with their subject and direction, say what belongs together and why.
5. **Facts:** never invent; what to do when something is missing.
6. **How you talk to the designer**, including how to say no and offer something better.
7. **When to ask the user, and when to stop.**

### How we write them
- Plain, direct sentences, each rule once, with the reason when it is not obvious.
- Say what to do first; "avoid" lists stay short.
- Examples only where words are not enough, always from another topic than the test posts.
- Fixed text first, changing data last, so the cheap cached price can apply.
- `design_agent.md` with its skill is not longer than the example (about 15,500 characters). *(2026-12-22: the owner's rewrite of `design_agent.md` with the skill is about 20,900; the test allows 21,500.)*
- Every file keeps its version number, which Langfuse shows on every AI call.
- **You read both prompts before the first paid run.** After a smoke run, a prompt is changed only for a problem we really saw, one change at a time.

## 11. Design quality: what the designer must be really good at

**The owner's goal:** clearer, better looking, more professional posts. The two agents are only the way to get there. If the pages do not look better, the plan has failed.

### Where we are now
I looked at the 36 pages of the last scored batch (v4-p3; for carousels, the first page):

| | Pages |
|---|---|
| Plain one-colour background | 34 of 36 |
| Only text, no visual at all | 16 of 36 |
| A ready-made block (with small icons at most) | 6 of 36 |
| A drawing made by the designer | 13 of 36 |
| Any gradient, shadow, rotation or cut-out shape | 0 of 36 |
| Average score: own drawing / only text / ready-made block | 3.38 / 3.06 / 2.17 (few pages, so only a hint) |

Even our best pages are text on a flat colour.

### Part of the reason is our own system
I drew one richer page by hand (gradient background, big shapes, a stack of 3D-looking blocks) and sent it through the real converter and checks. It was saved and rendered, but:

| Problem found | Effect | Fix |
|---|---|---|
| Soft transparent gradients (`stop-opacity`) are deleted | A soft glow became a hard purple circle | Allow it |
| A background drawing is reported as an error (outside the margin, in the footer) unless it has the role `decoration`, and **no design prompt mentions that role** | The designer learns to leave backgrounds empty | Explain it in the prompt |
| Shapes inside such a drawing still count as errors when they pass the page edge | Shapes cannot run off the page | Treat everything inside it as decoration |
| Text over a drawn shape is checked against the page colour, not against the shape | Text at 3.6:1 passed; the minimum is 4.5:1 | Measure the real pixels, as we already do for photos |
| A gradient defined in one drawing and used in another disappears without a message | One face of the block was missing | Report it to the designer |
| See-through colours (`rgba`) are removed | A glass card loses its fill, its border and its shadow, so nothing is left of it | Allow them in `background`, `border` and `box-shadow` |
| Gradient text loses `background-clip`, but keeps its transparent colour | The words become invisible | Give the text a solid theme colour and tell the designer |

The last two were found on 2026-12-21, when I sent the techniques of your sample posts through the real converter. These seven fixes are the first work of phase 2, and cost nothing to run.

A soft glow already works today when it is written as a CSS `radial-gradient` that ends in `transparent`. The prompt must say so.

### What we expect from the designer
| Skill | What good means | What it can use |
|---|---|---|
| **Background** | Part of the idea; gives depth and guides the eye to the content. A flat colour is fine when it is a choice with a reason | Colour fields, soft gradients, large shapes running off the page, quiet patterns, a picture |
| **Illustration (SVG)** | One main visual that explains the message. Clean geometry, one light direction, two or three tones per shape, layers, small finished details | Structures, exploded views, layers, paths, charts, icons at large size |
| **Pictures** | Only when the subject is a person, a place or a real object. The picture leaves calm room for the words | `make_picture`, beside the words or as the background |
| **Text design** | The headline is a designed object, not just big text | Strong size contrast, line breaks by meaning, a word on its own scale, outlined or rotated words, text that interacts with a shape, numbers as the main visual |
| **Alignment and space** | Shared edges, equal gaps, nothing that nearly lines up; empty space looks intended | The exact rules of `design.md`, plus measurements after every change |

**Clear comes first.** If a background or drawing makes the words harder to read or says nothing about the topic, it is removed. Your notes already named this problem: a brush curve and growing circles that meant nothing.

### How the agent works to reach it
1. `plan_directions` must say for each direction: the background, the main visual, the text design, and why they fit the message. The three directions differ in these, not only in layout.
2. **Build in layers:** background, main visual, headline, content, then details.
3. After each screenshot it asks the seven questions of section 6.
4. **Improve the drawing alone.** `edit_page` can already redraw one drawing without touching the rest. New: code then also returns a close-up of it, so the designer can see the details.
5. **Polish** starts with a craft pass: edges, gaps, line breaks, tones, small details.

The art direction skill also gets four or five short **technique examples**, all drawn by us: a soft glow behind the main visual, a marker behind the key words, a hub with curved lines, a product-style panel, and depth with three tones. They show *how* to draw something, not a finished layout, so that posts do not all look alike. You see them before they are used.

### You judge the look early
At the end of phase 2, before the agents can talk, you see the first real pages next to today's pages for the same posts, and next to the closest sample from `design-samples/`. **If they do not look clearly better to you, we improve the design work first** and do not continue to phase 3.

## 12. What your sample posts teach us

*Added 2026-12-21. I looked through `design-samples/` (80 files): LinkedIn posts you saved, Canva templates, carousel PDFs (up to their first 10 pages) and your own Loopwix posts. They show the level the final results must reach.*

### The main difference
**In the best samples, a picture explains the idea and the words support it. On our pages, the words do all the work.** Our last batch is mostly sentences on a flat colour, sometimes with a thin line beside them.

| | Best samples | Our last batch (v4-p3) |
|---|---|---|
| Main visual | A diagram, a product panel or a strong picture, often around half of the page | Often none, or a thin line |
| Words on a page | 30 to 50, middle value 42 (your 9 current Loopwix pages) | 34 to 81, middle value 66 (27 single pages; 3 whose words are not in the HTML are left out) |
| Headline | The key words stand out: colour, a marker behind them, or a new line | Mostly one colour |
| Background | Quiet depth: a soft glow, small dots, a tint, a large cropped shape | One flat colour |
| Items | Each has its own small drawing or icon in the same frame | Title and sentence, repeated |
| Ending | A clear next step in a button or a bar | One small grey line |

### Our own rules cause part of this
The "Avoid" list in `skills/social-post-design/SKILL.md` goes into today's prompts. It warns the designer away from things your samples do well. The new art direction skill replaces each of these bans with a rule about **when** to use it:

| Today's list says avoid | Your samples show | New rule |
|---|---|---|
| Glows, gradients, abstract shapes as filler | A soft glow gives depth and leads the eye (Loopwix) | Allowed behind the main visual or in a corner. Never behind small text, never as the only idea |
| One headline word picked out in colour | The marked words are the message ("fell from 37% to 2%") | Mark the words that carry the message, in one place per page |
| Content in rounded cards | Cards work when each holds something different (Meta Ads Structures) | A card needs its own drawing, state or example. No box around two lines of text |
| A small label above the headline | One quiet label tells the reader the topic | At most one per page |
| Interface as decoration | A chat or a code entry shows the product at work | Allowed with real words that explain the point |
| Small icons in circles | One clear icon per item helps scanning (AI Agents Are Shopping) | Allowed when each icon has its own meaning |

These bans **stay**: numbers when the order does not matter, a closing line that repeats the headline, emoji as icons, stretched boxes, everything the same size. Today's skill is not changed, so the comparison in Part D stays fair.

### Five post types
`plan_directions` names one for each direction. The three directions use at least two different types.

| Type | Use it when | Main visual | Words | Look at |
|---|---|---|---|---|
| **Statement** | One surprising fact or opinion | One picture, panel or huge number, with the headline over a calm part | 10 to 30 | `1797492604322.jpeg`, `Carousel 3 pg 1.png` |
| **Explainer** | How something works or fits together | A hub, flow, layers or tree, at least 40% of the page | 25 to 50 | `loopwix 02-single-live-systems`, `1796986873412.gif` |
| **Comparison** | Before and after, this or that | Two sides that **look** different, not only two lists | 25 to 50 | `loopwix archive 02-chatbot-vs-agent 04-compare` |
| **Proof** | A product, a process or a real moment | A chat, form, log or code panel with real words | 30 to 50 | `loopwix 03-single-verify-first` |
| **Guide** | 3 to 6 tips, steps or parts | One frame repeated, with a different small drawing in each, or one shape that holds them all | 40 to 80 | `SEO strategies.gif`, `1797440825020.jpeg` |

The word counts are starting points, not checks. Your approved words always win: if they are too many for the type, the designer asks the content agent.

### What each agent must do for this
**Content agent: deliver material for the picture, not only sentences.** A designer cannot draw a hub from three sentences. With the words, it hands over `showable`: what could be shown (what connects to what, what changes, which parts it has) and the short labels for it, 1 to 3 words each. A relation needs a source, like every fact.

**Example words.** A panel needs realistic content, such as "Can I move my booking to Friday?". These texts have the kind `example`. They never state a result or a statistic, you approve them with the other words, and a small "Example" label on the page marks them. Your Loopwix posts do the same with "Sample".

**Design agent: main visual first.** For each direction it writes down the type, the main visual, what that visual explains, and which words are marked. Then it gives the visual its space **before** it places the text.

### What we do not take from the samples
- **Tiny text.** `Linkedin algorithm.jpeg` and `chunking methods.jpeg` have more text than fits at our minimum of 22px. Our guide type stops at 6 parts.
- **Empty lower parts.** The inner pages of `1786792970618.pdf` leave about a quarter of the page unused.
- **Other people's work.** We learn techniques. We do not copy layouts, logos, characters or texts, and the agents never receive other people's files. `design-samples/` should not be committed (it is not in `.gitignore` yet).
- **One look for everything.** Your Loopwix posts are dark and purple. Naplinc keeps its three themes and its fonts.

### For carousels later (phase 6)
- The cover is a poster; the inner pages are calmer.
- Header, footer and title stay in the same place on every page.
- Each inner page has one point **and its own drawing** (`15_Terraform_Scenarios`).
- Something leads to the next page, such as a line that continues across the edge (`Carousel 3`).

---

# Part B: how it maps onto LangGraph

*Checked on 2026-12-21 against the LangChain, LangGraph and Deep Agents docs (JavaScript versions) and tested with our exact package versions and a fake model.*

## 1. Which library

LangChain offers three levels. All three run on LangGraph, which we already use.

| Option | What it is | Our choice |
|---|---|---|
| **Deep Agents** (`createDeepAgent`) | A ready-made agent for long, open work: files, shell, sub-agents, summaries | **No** |
| **LangChain** (`createAgent`) | A ready-made ReAct loop with add-ons ("middleware") | **Not now.** It works, but gives us little |
| **LangGraph** (`StateGraph`) | The base: steps, saving, pausing, parallel work | **Yes**, already installed (1.8.1) |

**Why not Deep Agents.** It is LangChain's default advice for new agents, so I looked for concrete reasons:
- Its helpers are **sub-agents**: one gets a task, answers once and forgets everything. Our two agents are colleagues who talk several times and must remember. That is a different pattern, called *handoffs* in the docs.
- It adds 8 tools we do not want (7 for files, 1 for sub-agents), with about 4,500 characters of extra instructions on every AI call. The file tools can only be hidden, not removed.
- Its automatic prompt caching is for Anthropic and Bedrock models. We use OpenAI.

**Why not `createAgent`.** I built the same test with both. They behaved the same. But `createAgent` would need a second version of `zod` (it brings 4, we use 3), all our tools rewritten, and our own model client (cost cap, retries, Langfuse) connected through a workaround. Our loop is about 25 lines and reuses the tools and the fake model we have. If we later want its add-ons, only `loop.ts` changes.

**What we take from their docs:** the handoff pattern, separate histories per agent, and starting each draft from a copy of the conversation (they call it a fork).

## 2. Map: plan → LangGraph feature

| What we need | LangGraph feature | How we use it |
|---|---|---|
| An agent that thinks and acts | `StateGraph` with a loop | `think` (one AI call) ⇄ `act` (one tool) |
| Agents that hand over to each other | Conditional edges | A `message_…` tool ends the agent's turn; the edge starts the other agent |
| Each agent's own memory | Separate state keys, agent graph called inside a node | `designTalk` and `contentTalk`; code copies only messages across |
| Three drafts at once | `Send` | As today; each gets its own copy of both conversations and the words |
| Save every step | Checkpointer (`SqliteSaver`) on the outer graph | Inner graphs use `.compile()` with no option: they inherit it. Today's `branchGraph` uses `checkpointer: false`, which is why it cannot continue |
| Pause for you | `interrupt()` and `Command({ resume })` | Approve words, pick, and `ask_user` |
| Continue after a crash | `invoke(null)` on the same thread | New **Continue** button |
| Live progress | `streamMode: 'custom'` and `config.writer` | Already connected to the app. New events below |
| Hard limits | Counters in the state, checked on the edge | Steps, draws, conversations, time |
| Try a prompt again without paying for earlier steps | `getStateHistory` and `updateState` (time travel) | For my testing only: restart from "words approved" |

**Not used, on purpose:** LangGraph's `retryPolicy` for AI calls (our model client already retries, so it would retry twice), token streaming (you need to see drafts and messages, not letters), and its long-term store.

## 3. The graphs

```mermaid
flowchart LR
  subgraph run [Run graph, saved in SQLite]
    direction LR
    I[ingest] --> C[content] --> AC{{approve_copy}} --> PD[directions] --> D1[draft x3] --> PC{{pick_concept}} --> PO[polish] --> F[finalize] --> CC[claim_check]
  end
  subgraph dr [Draft graph, also used for polish]
    direction LR
    DE[designer] -->|message| CO[content agent] --> DE
    DE -->|submit or limit| DO[done]
  end
  subgraph lo [Agent loop, used by both agents]
    direction LR
    T[think] --> A[act] --> T
  end
  D1 -.-> dr
  DE -.-> lo
```

Double boxes are the pauses for you. Three small graphs, and the lower two are reused everywhere.

```ts
// team/loop.ts — one agent's turn
new StateGraph(LoopState)                       // messages, counters, id
  .addNode('think', async (s) => ({ messages: [await rt.models.step(ctx, …)] }))   // one paid call
  .addNode('act', async (s, config) => runTool(s, config))                          // one tool
  .addEdge(START, 'think')
  .addConditionalEdges('think', (s) => (hasToolCall(s) ? 'act' : END))
  .addConditionalEdges('act', (s) => (endsTurn(s) || overLimit(s) ? END : 'think'))
  .compile();                                   // no checkpointer option: inherits the run's

// team/draft.ts — two agents talking
new StateGraph(DraftState)                      // designTalk, contentTalk, copy, versions, exchanges
  .addNode('designer', async (s) => fromLoop(await designer.invoke(toLoop(s))))
  .addNode('content', async (s) => answer(s, await content.invoke(withMessage(s))))
  .addNode('done', takeBestVersion)
  .addEdge(START, 'designer')
  .addConditionalEdges('designer', (s) => (s.waitingFor === 'content' ? 'content' : 'done'))
  .addEdge('content', 'designer')
  .compile();
```

**Why `think` and `act` are separate steps:** a saved step is never repeated. The AI call is saved before its tool runs, so a pause or a crash in a tool never pays for the same call twice.

## 4. What is saved

| State key | Holds | Note |
|---|---|---|
| `sources`, `brief`, `facts`, `concepts`, `branches`, `costs`, `errors` | As today | Picker, reports and score sheet keep working |
| `copy` | The approved words | Each draft has its own copy; the picked one wins |
| `contentTalk`, `designTalk` | The two conversations | Plain JSON messages |
| `versions`, `exchanges`, `steps` | Page versions and counters | Inside a draft |

**Screenshots are never put in the state**, only their file path. The checkpoint file saves the state after every step, so image data would grow it very quickly. It is already 52 MB. After a run is saved, its old steps can be deleted (`deleteThread`); I suggest this for runs older than 30 days, but only with your approval.

## 5. New live events

Same route as today: `config.writer` → `runs.ts` → the app. In the test, events from the inner graphs arrived without extra settings.

| Event | Shows |
|---|---|
| `copy_saved` | The words are ready or changed |
| `agent_message` | Who wrote to whom, the text, which draft |
| `draft_updated` | A new version of a draft with its picture, so you can watch it improve |
| `polish_started`, `polish_done` | Progress after your pick |

## 6. Rules from the docs that we must follow

1. **A paused step starts again from its beginning.** So `ask_user` calls `interrupt()` first and does nothing before it.
2. **Never put `interrupt()` inside try/catch.** It works by throwing. Our tool runner catches tool errors, so it must let this one through.
3. **A tool can run twice after a crash.** Files are named after the tool call's id, so a repeat overwrites the same file. `make_picture` first checks if this call already made its picture, so we never pay for it twice.
4. **One tool at a time.** Already set in our model client (`parallel_tool_calls: false`).
5. **Every tool call needs an answer in the history.** After `message_content`, code writes "sent" as the tool's answer and adds the reply as the next message.
6. **Only plain data in state and in `interrupt()`.** No image data, no class objects.

## 7. What I tested

A small copy of this design: two agents, separate histories, three parallel drafts, a conversation in each, a question during polish, saved in SQLite. Fake model, no cost.

| Test | Result |
|---|---|
| Three drafts at once, each with its own conversation | Works, no mixing |
| Question to the user, **new process**, then the answer | Continues; the AI call that asked is not repeated |
| **Process killed in the middle of draft 2**, then continued | Drafts 1 and 3 untouched. Draft 2 made 5 AI calls in total, the same as without the crash. Only the interrupted tool ran again |
| Live events from inside a draft | All 19 arrived |
| Three draws of 20 KB in each of three drafts | Checkpoint file grew to 6.6 MB, including temporary data |
| The same with `createAgent` | Same results |

Not tested yet: real AI calls, and real screenshots. That is phase 2 and 3.

## 8. Langfuse: following the whole story

**Goal:** open one post in Langfuse and read, from your idea to the finished page, what each agent saw, thought, said and did.

**Today** a post is split into several traces: `generate-post` until the first pause, then a new `continue-post` after each of your answers. They share a session, but you must open them one by one.

**New: one trace per post.** The trace id is made from the run id, so every part lands in the same trace, also after a pause or a server restart. I tested this in memory: two separate parts got the same trace.

```
design-post                                  one trace per run
├─ until-approval
│  ├─ content-agent              (agent)     one turn
│  │  ├─ content-think           (AI call)   prompt, answer, tokens, cost
│  │  ├─ save_facts              (tool)      accepted and refused facts
│  │  └─ save_copy               (tool)
├─ user-approved-words           (event)     what you changed
├─ after-approval
│  ├─ design-agent               (agent)     plans the 3 directions
│  ├─ draft                      (chain)     concept c1; c2 and c3 beside it
│  │  ├─ design-agent            (agent)     turn 1
│  │  │  ├─ design-think         (AI call)
│  │  │  ├─ draw_page            (tool)      review text, screenshot, problems found
│  │  │  └─ message_content      (tool)      the full message
│  │  ├─ content-agent           (agent)     receives it, answers
│  │  │  └─ message_designer     (tool)      the full reply
│  │  └─ design-agent            (agent)     turn 2, continues with the reply
├─ user-picked                   (event)     which one
└─ after-pick
   └─ polish                     (chain)     same structure as a draft
```

| You want to see | Where |
|---|---|
| The conversation | Every agent turn starts with the message it received and ends with the message it sent, in full |
| Why the designer did something | The `review` text in each tool call |
| What it saw | The screenshot at each draw and edit |
| Why a page was refused | The answer of `submit_design` |
| Which draft | `concept` on every step inside a draft |
| Which prompt | `promptVersion` on every AI call |
| Cost and time | Per AI call, added up per agent, per draft and per post |
| Old or new system | Tag `engine:classic` or `engine:team` |

- Each message gets an id, and the reply names the message it answers, so question and answer can be matched.
- The **Graph** tab should draw how the agents call each other, because Langfuse does this for traces with agent and tool steps. I check it on the first smoke run.
- Names are fixed in `trace/names.ts`, so saved filters keep working. The concept is a label, not part of the name.
- Chat edits and exports stay their own traces in the same session.
- If Langfuse is off or not reachable, the run continues normally, and `trace.jsonl` is still written.

**Tests (no AI cost):** a full fake run gives exactly one trace, also with a restart in the middle; every message appears on both sides; the three drafts are not mixed; the costs add up to the run's total; no step is outside the trace.

## 9. Docs used

[Handoffs](https://docs.langchain.com/oss/javascript/langchain/multi-agent/handoffs) · [Subgraphs and their saving](https://docs.langchain.com/oss/javascript/langgraph/use-subgraphs) · [Checkpointers](https://docs.langchain.com/oss/javascript/langgraph/checkpointers) · [Interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts) · [Streaming](https://docs.langchain.com/oss/javascript/langgraph/streaming) · [Graph API](https://docs.langchain.com/oss/javascript/langgraph/graph-api) · [Time travel](https://docs.langchain.com/oss/javascript/langgraph/use-time-travel) · [Deep Agents overview](https://docs.langchain.com/oss/javascript/deepagents/overview) · [Langfuse trace ids](https://langfuse.com/docs/observability/features/trace-ids-and-distributed-tracing) · [Langfuse agent graphs](https://langfuse.com/docs/observability/features/agent-graphs)

---

# Part C: the build

**Principles**
- The new system is built **beside** the old one, behind a switch (`engine: classic | team`). Nothing is removed until the test is won.
- Single-page posts only. Carousels stay on the old system until phase 6.
- Every phase ends with all unit tests and the typecheck passing.
- No paid run without your yes. Models: luna only. Never sol, and never terra (owner, 2026-12-22).
- No commit unless you ask.

| Phase | Result | Paid runs |
|---|---|---|
| 0 | Two bugs fixed, test switches ready | none |
| 1 | Content agent writes checked words | 1 smoke run, about $0.02 |
| 2 | Designer draws, looks and improves one page | 2 smoke runs, about $0.10 |
| 3 | They talk; three drafts, pick, polish | 2 smoke runs, about $0.40 |
| 4 | **Test and decision** | about $2 to $2.60 |
| 5 | In the app for you to use; becomes the default | 1 smoke run, about $0.20 |
| 6 | Later: carousels, then chat edits | separate plan |

The web app is changed only in phase 5. If the test fails, no app work is wasted. Until then I show you results as reports and in Langfuse.

## Phase 0: preparation

**Do**
1. Fix the `palette` bug: the block fallback fails when the AI returns `palette` as an object instead of a string (`nodes/design.ts`, `normaliseBlockJson`).
2. Fix the missing cost: a call that fails validation is charged to the budget but not to the run's total (`models/client.ts`, `ModelOutputError`, `graph/branch.ts`). Without this the cost comparison is wrong.
3. Add `--engine classic|team` and `--models <file>` to `scripts/run-scenario.ts`; record both in `report.json`.
4. Add `workspace/models.terra-design.json`: `strong` is `gpt-6.1-terra` for the drawing steps; the other `strong` steps move to `cheap` at medium effort, which is luna as today. **Not to be used (owner, 2026-12-22): nothing runs on terra.**

**Tests:** the saved failing `palette` answer now converts; a failed call appears in the total; the two switches.

**Done when:** the total of a run equals the sum of its trace.

**Result (2026-12-21): done, no paid runs.**
- `palette`: 39 of the 124 usable fallback answers saved so far had an object there. All 124 now convert.
- Cost: 23 saved runs reported $0.13 less than they paid. The cause was wider than `ModelOutputError`: any step that threw after a paid call lost its cost, also when the answer itself was valid. Now every paid call is written down when it returns, on the step's own part of the budget (`RunBudget.scope()`), and the run's total is made from that. Runs that failed or were cancelled take their total from the trace. The two-agent graph must do the same.
- `--engine team` is accepted as a name but refuses to run until phase 1.
- `--models` takes a path or a file name in the workspace.

The Langfuse work is already committed separately (`e73afe1`).

## Phase 1: the content agent

**New files**
| File | Contains |
|---|---|
| `packages/schema/src/team.ts` | `CopySheet`, `TeamMessage`, the tool argument schemas, the limits |
| `packages/agent/src/team/loop.ts` | `agentLoop`: the ReAct loop as a small LangGraph graph (`think` ⇄ `act`, see Part B), used by both agents. Ends on a message, a submit, a limit or the cost cap |
| `packages/agent/src/team/history.ts` | Saves conversations; screenshots are stored as **file references**, not image data, and loaded only for the model call |
| `packages/agent/src/team/content/` | The five tools and `contentTurn` |
| `packages/agent/src/team/copy.ts` | Checks the words, compares them with a page, makes a `Brief` from them so existing checks keep working |
| `packages/agent/src/team/graph.ts` | The new graph: ingest → content → question / approval |
| `prompts/content_agent.md` | Written new, as described in A10. The proven rules of `brief.md` and `facts.md` are carried over |
| `trace/langfuse.ts`, `trace/names.ts` (changed) | One trace per run, and the names of B8 |

**The words (`CopySheet`)**
```ts
{
  audience, coreMessage, angle, tone, contentShape, topicTags,
  headline: Text, headlineOptions: Text[],      // up to 2 more; the drafts may use different ones
  texts: Text[],                                // items, subtitle, small texts, in reading order
  groups: { name, textIds, note }[],            // which belong together, and why
  showable: { what, labelIds, factIds, note }[], // what could be drawn, and its short labels (A12)
  callToAction: string | null,
  mustInclude: string[],
  priorities: string,                           // what matters most, in the agent's own words
  version: number
}
// Text = { id, text, kind, required, factIds, note }   kind 'example' = realistic sample words, labelled on the page
```

**Change to existing code**
- `verifyFacts` gets a starting number, so facts added later keep the old ids.
- `claimCheck.ts`: `judgeTexts` and `numberVerdict` also accept the words from the sheet, so unsupported claims are caught **before** you see them.
- `claimCheck.ts` also learns the kind `example`: such a text needs no fact, but is refused when it states a result, a statistic or a claim.
- `interrupts.ts`, `run.ts`: new card `approve_copy`. Answers: approve (with your edits), or "change this" with a comment, which goes back to the content agent. Your edits are attached to the handover automatically.

**Tests (fake model):** a false quote is refused and the agent corrects it; an example text with a statistic is refused; a drawn relation without a fact is refused; a question pauses the run and the answer becomes a source; your comment returns to the agent; your edited words reach the handover; a restart during the pause keeps the conversation; no image data in the saved state; the parts before and after a pause are in one trace.

**Done when:** you have read `content_agent.md`, S1 and R5 give checked words, at least one useful `showable` and a full handover message, and one Langfuse trace shows both sides of the approval.

**Result (2026-12-21): done. S1, R5 and one S1 run with an answer, a comment, an edit and an approval passed on the real model (second round $0.0123, first round $0.0095).**
- **Checked live:** checked words, a `showable` and a full message in all three; one Langfuse trace per post with the question, the comment and the approval in it, and the same cost as the run.
- **Thinking:** every call uses OpenAI's Responses API. The two agents keep their thinking from step to step (`keepThought` in `models/client.ts`: sent back encrypted, `store: false`), also over a pause and a restart. A readable summary is on each `content-think` step in Langfuse and in `trace.jsonl`; OpenAI gives none for short thoughts. Today's system is asked as before, so the test stays fair.
- **Corrected after the first round:** the `save_copy` schema (OpenAI refuses inner `$ref`s); hand over after a good save instead of polishing; the claim check reads a short headline like a normal reader; `mustInclude` says where its terms must stand (changed after the last live run).
- **Known limits:** an idea without an answer from the user stays a thin post (headline and labels). R5 takes 70 to 90 seconds before the card.
- **The prompt was at version 3:** the owner's rewrite merged with the writing rules of version 1, then corrected after the first live round. The owner's own text is kept in `docs/content_agent.owner-draft.md`. **Version 4 (phase 3) adds its rules on the three directions** (section 11 of the prompt): work only on the direction and version you were given, never mix them, and ask the user nothing while the drafts run; tell the designer what is missing instead.
- Run it with `--engine team`. It stops at the approved words and prints the hand-over.
- **Still open:** a look at Langfuse's Graph tab.
- **Added to the plan:**
  - `prompts/claim_check_words.md`: the extra rules for the words (such as `example`), so today's `claim_check.md` stays as it is.
  - `team/messages.ts` is here already (planned for phase 3), because the hand-over needs it.
  - When the agent's steps run out before a clean save, its best refused words go to you with what is wrong with them. The run fails only when there are no usable words.
  - Words you wrote yourself are marked as yours. They are not checked against the facts, and the agents are told to keep them. Phase 2 must respect this mark in `submit_design`.
  - `read_source` opens only links you gave. A page's own text cannot send the agent to another address.
- **Changed:** the trace id is not made from the run id. The first part of a run writes its place in Langfuse into `run.json`, and later parts go under it. That gives one real root instead of a made-up parent.
- **Not in the app yet:** the server does not accept `approve_copy` (phase 5).

## Phase 2: the design agent, alone

**First: the seven fixes of A11.** Files: `packages/schema/src/allowlist.ts` (`stop-opacity`, see-through colours), `packages/measure/src/dom/index.ts` (parts inside a decoration), `packages/checks/src/layout.ts` (contrast from pixels over drawings and gradients), `packages/converter` (lost gradient, invisible gradient text), and the new prompt. See-through colours must also survive the editor and the export. The new contrast check is used only by the two-agent system until the test is over, so that today's system stays comparable. The other fixes apply to both.

**Test for them:** the page I drew by hand became a fixed test page (`packages/agent/test/pages/layers.html`). Its soft glow stays soft and its background gives no false error.

That page alone is not enough: its text is readable once the glow is soft (at least 8.8:1), its background already has the right role, and its gradients are in the right drawing. So four small test pages are added: text that is really too faint over a shape, a gradient used from another drawing, a glass card, and gradient text.

**New files**
| File | Contains |
|---|---|
| `team/design/tools/*.ts` | The tools (`message_content` in phase 3) |
| `team/design/page.ts` | One path for every change: HTML → `convertNode` → `checkNodeV1` → word comparison → screenshot → saved version |
| `team/design/gate.ts` | Blocked or information (section 7) |
| `prompts/design_agent.md`, `skills/art-direction/SKILL.md` | Written new, as described in A10. The hard rules and space arithmetic of `design.md` are carried over |

**Notes**
- `draw_page` uses today's page format (`DesignPageLlmSchema`); `edit_page` uses today's edit operations (`ApplyEditArgsSchema`). Both get the `review` field in front.
- After each change the designer gets: the screenshot, blocked problems, information, what the converter removed, and the part list with ids for `edit_page`.
- Versions are saved in `concepts/<id>/versions/<n>/`. `go_back` and the "best version" rule use them.
- Only the last 2 screenshots stay in the conversation (`trimImages`); older ones become a note.
- `plan_directions` reuses the concept schema and `conceptsDiffer`; the headline comes from the approved options. New fields: `postType`, `mainVisual`, `whatItExplains`, `markedWords` (A12).
- An `example` text on the page without a visible "Example" label is blocked.
- The new skill does not include today's "Avoid" list. Its rules are the table in A12.
- `make_picture` reuses `makePicture`. The limit of 2 is counted in one place for all drafts, so two drafts cannot both take the last one.

**Tests:** changed words are refused; a missing required text is refused; a big gap is questioned once and then accepted with a reason; `go_back` restores exactly; at the step limit the last unblocked version is used; a bad HTML answer does not end the draft.

**Done when:** you have read `design_agent.md` and the art direction skill, one draft of S1 finishes, Langfuse shows a written review after every screenshot, and **you have compared the first pages (S1 and R5) with today's and with the closest samples, and like them better than today's**. If the drawings are the weak point, the next thing to try is showing the designer two of your own Loopwix posts as pictures.

**Result so far (2026-12-21): built, and tested with the fake model only. No paid run yet.**
- **What runs:** `--engine team` goes from the notes to one finished page: words → approval → three directions → a draft of the first (strongest) one. The other two drafts, the pick and saving to the project come in phase 3.
- **The seven fixes of A11 are in.** The pixel contrast check is used by the two-agent system only.
- **The technique examples** in the skill are a test: each one goes through the real converter and checks in all three themes. Their pictures: `docs/art-direction-techniques.png`.
- **To read a run without Langfuse:** `run-scenario` prints what the designer wrote before every version, and what blocked it.
- **Test D is ready:** `--skill art-direction` gives today's system the new art direction in place of its own skill and Avoid list.

**Different from the plan above, on purpose:**
- `message_content` comes in phase 3, with the conversation. Until then the prompt says that the words cannot be changed. So phase 2 has seven tools.
- `draw_page` has its own small page format, without ready-made blocks: those pages scored lowest (2.17).
- `edit_page` has one operation more than today's chat: `insertHtml`, which adds a part. Without it a forgotten part would cost a full redraw.
- `go_back` also asks for a short reason. A page that cannot be converted does not count as a draw.
- Words inside a part with the role `decoration` do not count as being on the page, because nothing there is checked. This closes a way around the checks.
- At most one of the three directions may be type only.
- **2026-12-22:** the owner rewrote `design_agent.md` (their v3.0, file version 2). Put back in it: the version header, the slot for the skill, and the exact space, size and drawing rules. Taken out of the skill: what the owner's text already says.

**Paid runs (2026-12-22), S1 and R5, `gpt-6-luna`. Every run passed 5/5 checks.**
| Round | Label | Cost | What changed before it | What we saw |
|---|---|---|---|---|
| 1 | `team-p2` | $0.024 | — | A main visual on every page, unlike today's. But flat dark backgrounds, an empty bottom, 61% said twice, three S1 directions that were one idea, and 3 of 6 edits failing because values were not JSON |
| 2 | `team-p2b` | $0.049 | Plain values in `edit_page`; two of the owner's Loopwix posts shown as pictures (`workspace/references/`, not in git); one hard look before the first accepted submit, with the page beside the posts; a Backgrounds section in the skill; at least two materials | Backgrounds with depth. The hard look found real gaps and fixed them. But every page used the same glows, and R5 lost 4 edits to `move.x` (it replaces the offset, it does not add) |
| 3 | `team-p2c` | $0.046 | Eight kinds of background, each direction a different one (code checks it); contrast rules for background colours; an unused lower fifth of the page is asked about once; a text may not repeat the headline's number; `move.x` explained | Different backgrounds per direction (grid, keyhole shape, picture; dots, glow, stage). R5 shows 61 of 100 dots, and 61% is said once. Still: the drawn page is the night one each time, as only the first direction is drawn |

What is left for phase 3: draw all three directions so the light and accent backgrounds are seen, and let the owner pick. A finding for the owner: on `light`, white on `accent2` (#1F8A70) is 4.2:1, under 4.5:1.

## Phase 3: the conversation, drafts, pick and polish

**New files**
| File | Contains |
|---|---|
| `team/messages.ts` | Builds the message each side receives, with the attachments of section 4 |
| `team/draft.ts` | One draft: designer turn → content turn → designer turn, until submit or a limit |

**Do**
- Graph: directions → three drafts in parallel (LangGraph `Send`) → `pick_concept` → polish → `finalize` → `claim_check`. The last two are today's code.
- **Every step of every draft is saved.** Today a server stop in the middle of a design loses the run. Here the run is marked `stopped` and can continue from the last step (`invoke(null)`). `recoverRuns` does not continue by itself, because that would spend money without asking.
- The run's cost is rebuilt from `trace.jsonl` when it continues. The saved state does not yet hold the cost of an unfinished draft, so the cost cap would otherwise count too little.
- Concept ids stay `c1`, `c2`, `c3` and the result has today's shape, so the picker, the reports and the score sheet work without changes.
- "Three more" starts new directions from the same words.
- In batch mode the test answers for the user, and **all three drafts are polished**. Otherwise finished pages of the old system would be compared with unfinished ones.
- Langfuse: the complete trace of B8, with both sides of every conversation.
- `metrics.json`: draws, edits, conversations, words changed, refused submits, and why each draft stopped.

**Tests:** a full run; two drafts change the words differently and do not affect each other; the third conversation is the last; a short message is returned once; the content agent refuses to invent a number; a question during polish pauses and continues after a restart; the process is killed in the middle of a draft and continues without repeating a finished AI call; one failed draft leaves two; the cost cap ends with the best version.

**Done when:** a live S1 run finishes, I have read every message against the five points in section 4, and you can follow the whole post in one Langfuse trace.

**Result so far (2026-12-22): built, and tested with the fake model only. No paid run yet.**
- **What runs:** words → approval → three directions → three drafts at once, each with its own conversation → the pick (interactive), or all three polished (batch) → the picked one saved with its words → claim check. "Three more" adds `c4` to `c6`; the first three stay on the card.
- **Each draft has its own words.** A draft's copy, facts and sources are saved in `concepts/<id>/words/`. The picked draft's words become the project's (`source/copy.json`, `brief.json`, `facts.json`), and the final note tells the user which words changed during design and which facts were added.
- **A stop:** at server start `recoverRuns` marks a two-agent run that is not waiting at a card as `stopped`. `continueRun` goes on from the last saved step and rebuilds the cost from `trace.jsonl`. A finished AI call is not repeated (tested).
- **Found and fixed while testing:** a cancelled run's drafts kept running and paying. LangGraph does not pass the stream's abort signal to the agent loop inside a draft (a graph run by a subgraph that `Send` started). `graph/stop.ts` now keeps one switch per run, and the agent loop checks it before every AI call. The stopped step is not saved, so it runs again on continue.
- **`metrics.json`** has `team.drafts`: for each draft its draws, edits, conversations, messages, words changed, refused submits, whether it was submitted, and why the draft and its polish stopped.
- **Langfuse:** the three drafts sit under `after-approval`, the polish under `after-pick`. Every message is the output of the side that wrote it and the input of the side that read it.
- **`run-scenario --engine team`** checks `drafted`, `polished` and `saved`, plus the scenario's own checks that apply to two agents. It prints every message of every draft in full, for reading against the five points.
- **Tests:** `team/draft.test.ts` covers the nine tests above, plus the question that waits for the pick and "three more". The Langfuse test follows one conversation through the pick and the polish.

**Different from the plan above, on purpose:**
- The parts the designer points to are attached as their text and role, not as HTML (`attachParts`, at most 3): the content agent judges words, not code.
- The polish is a craft pass, not a new draft: at most one new drawing (`polishDraws: 1`), 8 steps and 4 minutes (75 seconds since the phase 4 prep).
- A question during a draft is noted, not asked, because three drafts at once would ask three times. It is asked once after the pick, and the content agent opens the polish with the answer. In batch mode nobody answers, and the designer is told that the question was not asked. If nothing was asked after the pick, the content agent may ask one question during the polish.
- At most 3 conversations per design, counted over the draft and its polish together.
- The server has no route to continue a stopped run until phase 5. The web app treats `stopped` as finished.

**Paid runs (2026-12-22), `gpt-6-luna`.**
| Round | Label | Cost | What changed before it | What we saw |
|---|---|---|---|---|
| 1 | `team-p3` | $0.236 (S1 $0.096, R5 $0.140) | — | S1 9/9, R5 11/14. All six drafts ready and polished, 6 to 9 versions each, real craft passes. But **no conversation in any draft**: in R5 the designer made up captions, was blocked, and worked around it alone |
| 2 | `team-p3b` (R5 only) | $0.104 | When words are blocked (a made-up text, a missing one) or an empty area is asked about, the designer is told to ask the content agent with `message_content`, while it has conversations left | **Two of three drafts talked.** Both designers asked for a shorter author line to fit 70 words, with the problem, what they tried, the limit and a suggestion. The content agent saved a shorter line in each (c3: the user's own words, not the designer's suggestion) and said what must stay. All five points are in every designer message |

Found in round 2, and fixed after it (fake model only, no paid run):
- **A number split from its sentence.** The saved c1 split the headline into "61%" and the rest; the final claim check read "61%" alone and flagged it. Now a part that is a piece of an approved text the page shows in full carries that text's facts (`claimsOf`).
- **Each draft against its own words.** `itemsPresent` held every draft to the project's words, so c2, whose words changed, failed. With two agents it is now checked per draft (`evaluatePerDesign`).
- **The source line.** The content agent wrote the survey into a `detail`. The prompt (version 5) now asks for a short `source` text when the material names where it comes from, and code gives the source role to a part that shows an approved `source` text, whatever role the designer chose (`markSources`).
- Not changed: R5's `costMax` of $0.10 was set for today's system; three polished drafts cost $0.10 to $0.14.

**Still open (needs the owner):** following the post in one Langfuse trace (run `rmxy5ianx-xggt`).

## Phase 5: into the app (built 2026-12-22)

- `CopyReview.tsx`: the words card, with edit fields, facts behind each text and a "change this" box.
- A **Continue** button for a run that a server stop interrupted.
- The conversation shown live in the chat ("Designer → Content agent: …"), folded by default.
- After you pick: "Polishing…" with a **Stop and keep this** button.
- At the end: the list of changed words.
- `team` becomes the default for single posts. The old steps stay only for carousels. `docs/how-generation-works.md` is rewritten.
- Tests: new e2e flows with the fake model; all 46 existing ones pass.

**Result (2026-12-22): built and tested with the fake model only. No paid run yet (the plan's smoke run, about $0.20, needs the owner's yes).**
- **Words card** (`chat/CopyReview.tsx`): every text editable with its limit, the facts and quotes behind it, optional texts marked, what is not settled yet, what changed since the last look, and the content agent's letter to the designer (folded). **Approve** (with the number of your changes) or **Ask for this change** with a comment, which goes back to the content agent and brings the card again.
- **The agents' work in the chat**, folded by default, one lane per part: the words, the directions, each draft and the polish. Each step shows who works, the tool's label, the designer's written `review` ("What it sees"), the model's thinking summary ("What it thought"), and the tool with its short arguments and its answer; every message between the agents in full, with the one it answers; every page version as a picture. A running lane's header says live what happens ("Designer: Drawing the page…"). Built from AI Elements (Chain of Thought, Reasoning, Tool, Shimmer) in `components/ai-elements/`, adapted: our events instead of the AI SDK's message parts, Base UI's collapsible, plain text instead of Streamdown and Shiki, a CSS shimmer instead of `motion`, so no new packages. After a reload the lanes are rebuilt from the run's recorded events.
- **New events** (`@vb/schema` run.ts): `agent_step` (thinking summary, tool, short arguments: a page's HTML is only counted, `team/visible.ts`), `agent_tool_result`, `copy_changes`. They come from the agent loop (`team/loop.ts`) and the save.
- **Picker:** "Pick a draft"; a draft still being made shows its newest page with its version and how many problems block it. **Use and polish this** starts the polish.
- **Polish card** with **Stop and keep this** (`POST /api/runs/:id/finish-polish`): the designer ends before its next AI call (new turn stop `user`, "you stopped it"), and the run saves the best version it has. A reload during the polish shows this card again (`polishing` on the run record).
- **Continue** (`POST /api/runs/:id/continue`): `/runs/active` now also returns a `stopped` two-agent run; the card offers Continue (spends money, so only by hand) or Discard (cancels).
- **At the end:** "Words after design": changed texts (before struck through), new facts, labels the designer added. The text note stays for batch runs; in the app the card replaces it.
- **Default:** a chat message on an empty single post starts the two agents (`engineFor`); the composer's **Engine** switch can choose Classic; a carousel always uses the classic steps. The scenario CLI keeps classic as its default, because its lists include carousels. `docs/how-generation-works.md` has the two-agent flow as section 3.
- **Tests:** unit tests for the visible steps, the default engine, "Stop and keep this" (no AI call after the stop, the picked draft saved), the server routes (words card edits and comments, continue, finish-polish refusals) and the app's reducer. Two new e2e flows with a scripted model (`e2e/fixtures/fake-team.ts`, loaded with `VB_FAKE_ROUTES`; a slow polish so it can be stopped by hand): the whole flow from the words to the saved post, and Continue after a stop with the lanes rebuilt. All 48 e2e pass (the classic generate spec now chooses Classic); full unit suite green except one classic timing test that passes alone.

## Moodboard skills and the agent's own footer (built 2026-12-22)
The owner's decisions: the reference posts are gone; the footer is drawn by the design agent, not code; three moodboards (middle, title, footer) are skills the agent reads when it decides to, with their pictures. They are references, never rules: use, change, combine or leave them, all by the agent's own reasoning. A suggested order (middle, then title, then footer) is in the prompt, not enforced.

- **Skills.** `skills/middle-types` (board-1 types 1–24, board-2 types 25–42), `skills/title-types`, `skills/footer-types`; pictures beside SKILL.md, committed. Front matter `agent: design-agent` keeps them out of today's chat agent. The design agent's `load_skill` (team/design/tools/skills.ts) returns the text once and the boards when they are not in view; the prompt (v4) lists them with `{{skillList}}`.
- **What the agent sees.** Boards are counted apart from screenshots (history.ts): the boards of the last `TEAM_KEEP_BOARDS` = 2 skills loaded, the newest copy of each; the page stays in view. A draft goes on from the planning conversation with what was read there.
- **Planning steps.** One step more per moodboard skill; refused plans are counted as tries (`planTries`), so reading never costs a try.
- **Footer.** No code footer in the two-agent flow (converter `footer: false`, no `ensureFooter`, no `footerNote`). The brand's name and handle, and a source line code makes from linked sources when the words have none, are allowed words (team/design/footer.ts). One rule stays: a page showing facts from a source shows the source line somewhere readable, else it is blocked. A part the agent names "Footer" is renamed "Page footer" so no check skips it. The footer-zone check does not apply to these pages.
- **Langfuse.** Each `load_skill` is a tool observation under `design-agent` with metadata `skill`, `version`, `found`, `firstRead`, `boardsSent`, `boardsInView` (and `toolCallId`, `concept`), filterable in Langfuse. In every traced model input, each picture comes after a text label `[image: <caption>, <detail>]` (trace only; the model gets the picture). The prompt version names the skill versions.
- **Live check 1** (2026-12-22, S1,R5,T5, $0.4164, `reports/2026-12-22-moodboards`): every draft read the moodboards; middles and titles varied; footers all agent-made but 7 of 9 the same thin line, and false footerClear errors in the reports.
- **Fix (7ad6615):** footerClear only on pages with a code footer; each direction plans a `footer` (concept field, carried into the draft text); footer skill v2, prompt v5.
- **Live check 2** (2026-12-23, S1,R5,T5, $0.3548, `reports/2026-12-23-footers`): no footerClear errors; nine different footers (a line leading to the brand, a tab, a vertical signature, a route ending on the source, a centred signature, a source bar, a CTA pill, a CTA ticket, a dark band with the CTA). Left open: the handle was dropped on all nine and T5 c1 has no brand; S1 c3's vertical brand is small; R5's headline "61%" was flagged overstated by the claim check; T5 c1 added step numbers 1–5 (numbersSubsetOf).

## Phase 6: later, separate plans

1. **Carousels:** one designer draws all pages in one conversation, so the pages can fit together, following the carousel points in A12. Only 1 of 24 scored carousel concepts was postable, so this may gain the most, but it is harder.
2. **Chat edits:** the same designer continues its conversation when you ask for a change. Then the separate edit reviewer goes too.

This plan replaces phases P4 (drafts first) and P5 (reviewer) of the vb4 plan for single posts. P6 and P8 are not affected.

---

# Part D: the test and the decision (phase 4)

## 1. What we compare

| | System | Model for drawing |
|---|---|---|
| **A** | Today's | luna |
| **C** | Two agents | luna |
| **D** | Today's, with the new art direction text | luna |

**No terra arm (owner, 2026-12-22): nothing runs on terra, also not in a test.** The arm B of the first plan (today's system on terra) is dropped, and so is the letter, so that old reports keep their meaning. When luna falls short, the answer is better prompts, checks and references, not a bigger model.

**D is there because C changes two things at once**, the structure and the prompts. Without D we could not tell which one helped. If D does as well as C, the simpler system is enough. D uses the same art direction skill as the designer, through a switch in `run-scenario.ts` (phase 2). The switch **replaces** today's skill and its "Avoid" list; with both, the prompt would contradict itself.

**Posts:** R2 (idea with a result), R5 (statistic, today's weakest), R7 (news, weak), R12 (framework, today's best, to notice if we make something worse). Three concepts each: **36 pages to score**.

All three are run fresh, because the prompts changed after the last scored batch.

## 2. How we score

- One blind sheet with all 36 pages mixed (`scripts/score-sheet.ts` already does this).
- **Please score them yourself.** An AI's opinion followed your scores only weakly (0.35), so it cannot replace yours.
- **No calibration sheet (owner, 2026-12-22):** `design-samples/T1` to `T7` are posts that were really published, so they already show what "would post" means; they stay the target look, not something to score.
- I also report how many pages have a designed background and a main visual, the post type and the word count, as information only.
- I also report cost, time, how often the agents talked and whether it helped, and I read all messages.

## 3. How we decide

Your scores for single posts vary by about 0.7 points. With 12 pages per system, a difference under about 0.6 can be luck. So this test decides only the next step.

| Result | Next step |
|---|---|
| C beats A by 0.5 or more, and has at least as many postable pages | Confirm on all 10 single posts (A and C, 60 pages, about $1.50), then phase 5 |
| D about as good as C | Keep today's system with the new art direction text. No app work for two agents |
| Neither better | Stop. Keep today's system, no app work done. Work on the prompts and example designs instead |

**Final goal, unchanged:** average 4.0, and at least 7 of 10 posts with a concept you would post.

## 4. Cost

| | Estimate |
|---|---|
| A: 4 posts at about $0.03 | $0.13 |
| C: 4 posts at $0.10 to $0.14 (all three polished; measured in phase 3) | $0.40 to $0.56 |
| D: 4 posts, like A | $0.13 |
| **Test** | **about $0.70 to $0.85, stopped at $1.20** |
| Smoke runs in phases 1 to 3 | about $0.50 |

- A is measured. C was measured in phase 3 (S1 $0.096, R5 $0.104 to $0.140).
- For normal use, where only the picked draft is polished, I expect $0.06 to $0.12 per post on luna, against about $0.035 today.
- OpenAI's price page lists a price for *writing* to the cache, 25% above the input price. It does not say whether every request pays it, and our cost counting leaves it out. Compare one run with OpenAI's bill before the test.

## 5. Time per post

Today all three concepts take about 165 seconds. One draw takes about 30 seconds on luna. I expect a draft to take 90 to 150 seconds, and since the drafts run together, about the same as today in total. If it is slower than 200 seconds, I lower the limits before the test.

**Measured in phase 3 (luna), seconds:**
| Stage | S1 | R5, round 1 | R5, round 2 |
|---|---|---|---|
| Words | 24 | 51 | 61 |
| Three directions | 10 | 11 | 11 |
| Three drafts (the slowest) | 142 | 259 | 132 |
| Polish (the slowest) | 49 | 50 | 51 |

The drafts were the slow part: with 4 minutes a draft could take 259 seconds. **Lowered in the phase 4 prep:** a draft has 2 minutes and a polish 75 seconds, each then "finish now" with 2 more steps. So the three concepts after the approval take about 160 seconds at most, as today. A first submit after the time is up is taken without the hard look when fewer than 2 steps are left to act on it.

## 6. The test as the owner set it (2026-12-22)

This replaces the A/C/D comparison above. **No comparison between systems and no blind scores.** The owner's words: get what the published posts are about, run our agents on it, and see how creative the new designs are, not the same as the originals.

- **Scenarios `T1` to `T7`** (`workspace/scenarios/`): the content of each post in `design-samples/`, written as a person's notes. Only the words and facts, nothing about the original's look. The authors' bylines and newsletter plugs are left out, so the pages carry our brand.
- **The agents never see the originals.** The designer's only references are `workspace/references` (the owner's loopwix posts), so any likeness can only come from the content.
- **What the owner looks at:** each original beside our three concepts. Is each concept its own idea? Is it creative? Would it be posted? The automatic checks still run: words, numbers, sources, items on the page, cost, and the 200 s time.
- **Run** (only after the owner's yes; luna only, never terra), from `visual-builder/`: `npx tsx --env-file=.env scripts/run-scenario.ts T1,T3,T4,T2,T6,T5,T7 --live --engine team --label p4-T --max-usd 1.0`. The dense posts go last, so the cap skips those first.

### Result of the run `p4-T` (2026-12-22, luna, $1.09)

All 7 posts ran; 21 designs, 3 per post, all ready. Review page: `workspace/reports/2026-12-22-p4-T/review/index.html` (each original beside our three, with notes kept in the browser).

| Post | Cost | Three designs in | Failed checks |
|---|---|---|---|
| T1 | $0.120 | 199 s | page checks; source missing on c1 |
| T2 | $0.204 | 220 s | page checks; sources not linked; cost; time |
| T3 | $0.141 | 190 s | page checks |
| T4 | $0.167 | 163 s | page checks; cost |
| T5 | $0.133 | 179 s | page checks; claim "has five stages" overstated |
| T6 | $0.139 | 213 s | page checks; time |
| T7 | $0.188 | 187 s | page checks |

First look (before the owner's review):
- **No copies.** Every design is its own idea; none looks like its original. The three per post differ in layout (chart, split, object, photo, timeline, type poster).
- **The dense posts lose their content.** T5 shows 5 stages, not 20 workflows; T6 drops the code; T7 shows 4 workstreams and role/rules/trigger, not the 12 skills and 6 steps. The content agent's rule "one idea, not a summary" turns an infographic people save into a simple post. The originals of T5 to T7 are dense and were posted, so this rule needs the owner's decision.
- **The same three backgrounds in every post:** c1 dark, c2 cream, c3 yellow, from the brand palette. Across 21 pages they read as one family.
- Small: T3 says "ABC is hiring" (the name taken from the email address); T4 highlights the word "often" in all three designs (the claim check's hedge shown as emphasis); T1 c1 labels both bars the same; many pages leave 100 to 240 px empty at the bottom.
- Time: with the new limits the three designs took 163 to 220 s, median 189 s (phase 3: 132 to 259 s for the drafts alone).

### Fixes after `p4-T` (2026-12-22, built and tested with the fake model; no paid run yet)

**The empty lower part of the page.** It was on 18 of 21 designs (80 to 512 px, measured from the pixels), because:
1. the fill check let content stop 96 px above the footer zone, and the zone itself (y 1206–1286) holds only the small brand name;
2. it never blocked: the designer was asked once, only above 228 px, together with the hard look, and answered with other changes;
3. centred layouts were not held to fill at all (T3 c1: 512 px empty);
4. the prompt excused it ("Do not assume an empty area is automatically a problem", "unless open space is the idea") and kept the source line out of the footer, so it sat above the footer as the page's last line.

Now, on the design agent's pages only:
- Content ends at most 48 px above the footer zone (`TEAM_FILL_MAX_GAP`); a centred page may leave more below only when the space above it is about as large. The check **blocks the submit**, with how to use the height.
- **The approved source line goes in the footer, beside the brand**, set by code when the page does not draw it, and it counts as shown.
- The prompt (`design_agent.md` version 3) asks for the page used to the bottom and the source left to the footer.
- `run-scenario` reports `bottomUsed` for each design.

**A bug, found on the way:** the claim check and must-include read no text with the role `source` (phase 3 gave approved source lines that role), so T1 and T2 failed "Search Engine Roundtable is not on the page" with the source plainly shown. Must-include now reads every text a reader sees, the footer included.

**The same three backgrounds.** The brand has three themes, the prompt allowed only their colours, and the three directions took night, light and accent in that order (6 of 7 posts). Now: the theme follows the idea (the strongest direction is not always the default, two may share a theme with different backgrounds); lighter and darker tones of the theme are allowed, and one colour of the post's own (for the main visual and marking, never body text). More themes in `brand.json` stay the owner's choice.

**Also fixed:** the scenario list test did not know T1 to T7 (it failed after the phase 4 commit).

## 7. Prep and how to run it (2026-12-22)

- **Calibration:** not needed (see section 2). `score-sheet.ts --samples <pictures or folder>` can still make a blind sheet of plain pictures.
- **The test** (only after your yes; luna only), from `visual-builder/`:
  - A: `npx tsx --env-file=.env scripts/run-scenario.ts R2,R5,R7,R12 --live --label p4-A --max-usd 0.2`
  - C: the same with `--engine team --label p4-C --max-usd 0.8`
  - D: the same with `--skill art-direction --label p4-D --max-usd 0.2`
  - Together at most $1.20, the stop in section 4.
  - The sheet: `npx tsx scripts/score-sheet.ts workspace/reports/<date>-p4-A workspace/reports/<date>-p4-C workspace/reports/<date>-p4-D`, 36 pages mixed.

---

# Risks

| Risk | What we do |
|---|---|
| Luna does not see its own mistakes | Written review after every look, the measurements as a second pair of eyes. A stronger model is ruled out (owner, 2026-12-22) |
| The designer is happy too early | It must answer the checklist, and a big gap is questioned once |
| Endless discussion | 3 conversations, step, time and cost limits |
| Better prompts hide whether two agents help | Test D |
| The new prompt is inspiring but loses layout quality, as in P2 | The exact space and size rules stay in it |
| Backgrounds and drawings become decoration without meaning | "Clear comes first" (A11), and the reason for each is written down in `plan_directions` |
| Lifting the bans brings the "AI look" back (glows and cards everywhere) | Each one has a condition (A12). You compare the first pages at the end of phase 2 |
| Example words look like real facts | They are labelled, approved by you, and may not contain results or statistics |
| All posts start to look like the samples | Five types, three themes, and the agents never see other people's files |
| Luna cannot draw well enough in SVG | You saw pages in phases 2 and 3. Terra is ruled out (owner, 2026-12-22), so the answer is better prompts, checks and references |
| Messages are still too thin | Five-point rule, examples, short messages sent back, and I read them in the test |
| Words drift away from what you approved | Code compares every text with the approved words |
| A source tries to give the agents orders | Sources stay marked as data. No message between agents can switch off a code rule |
| The conversation gets long and expensive | At most 3 full draws, 2 screenshots, separate histories |
| The model's hidden thinking is not carried from step to step in our client | The written `review` carries the reasoning. Passing hidden reasoning along is a possible later improvement |

---

# Decisions

**Decided by the owner on 2026-12-21**
- The plan, including plain LangGraph.
- The Langfuse work is committed first.
- About $0.50 for smoke runs in phases 1 to 3. The test in Part D is asked for again.
- One Langfuse trace shows the whole story (B8).
- The prompts are written new, following the example (A10).

- Illustrations: structures and shapes in SVG, generated pictures for people and real objects.
- Test D is added.
- The final goal is clear, good looking, professional posts. The designer must be strong in backgrounds, SVG illustration, pictures, alignment, space and text design (A11).
- The posts in `design-samples/` show the level the results must reach (A12).

**Decided by the owner on 2026-12-22**
- **The two-agent system is the way forward.** After the run `p4-T` the owner judged that it works; from here on all new work goes into this flow. This is the phase 4 decision: phase 5 (into the app) is open, and the old steps stay only until carousels move over (phase 6).
- Never terra, never sol: luna only.
- No calibration sheet; the test is the published posts T1 to T7 redesigned (Part D, section 6).
- To fix in this flow, found in `p4-T`: the empty lower part of the page, the same three backgrounds in every post, and dense posts (T2, T5 to T7) that lose their content.

**Still open**
1. **Phase 2 is built, not yet run on the real model.** Next: you read `prompts/design_agent.md` and `skills/art-direction/SKILL.md`, then the smoke runs of S1 and R5.
2. **An extra headline font?** The brand has Outfit and JetBrains Mono only. One more display font would give more variety in text design. I suggest we first see what phase 2 does without it.
3. **Dense cheat sheets?** Several samples are full-page sheets with small text. I suggest leaving them out for now and stopping at 6 parts, because our minimum text size is 22px.
4. **Example words in panels (A12):** are you happy with realistic sample text when it carries an "Example" label? I suggest yes; without it, the proof type is not possible. Phase 1 is built this way; a no means taking one kind and one prompt section out.
