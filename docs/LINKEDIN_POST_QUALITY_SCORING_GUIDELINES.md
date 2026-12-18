# LinkedIn Post Quality: Scoring Guidelines

This document defines the **evaluation metrics**, **criteria**, and **LLM output contract** for scoring a single LinkedIn text post. It is derived from `Linkedin_post_quality_maker.txt` (influencer guidance and a sample review layout) and consolidated into a **non-overlapping** metric set suitable for automated scoring.

## Purpose

- Score post quality **per metric** on a **0–10** scale.
- For each metric, surface **what works** (strengths) and **what to improve** (gaps or risks), grounded in the post text—not generic platitudes.
- Support product UX patterns such as an overall score (optional rollup) and a **criteria breakdown** section.

## Out of Scope for Single-Post Scoring

Some ideas in the source material apply to **behavior over time**, not one draft:


| Idea                          | Why excluded                          |
| ----------------------------- | ------------------------------------- |
| Posting consistency / cadence | Requires history and schedule context |
| Long-term audience momentum   | Not observable from one post body     |


These may be tracked separately in analytics or profile-level features.

## Global Scoring Rules

1. **Evidence-based**: Every score and bullet must cite reasoning tied to **actual wording, structure, and formatting** of the post (including implied line breaks if the input preserves them).
2. **Platform realism**: Assume LinkedIn’s feed behavior—readers skim; the **first ~2–3 lines** matter disproportionately before “See more.”
3. **Non-clickbait hooks**: Reward **clarity + tension + curiosity**, penalize manipulative emptiness or misleading openers.
4. **Tone neutrality**: Do not penalize a post for being funny vs serious vs analytical if the **voice is coherent** and appropriate to the stated intent (infer intent from the text).
5. **Missing sections**: If a metric is **not applicable** (e.g., no CTA in a pure observational post), score **n/a** with a one-line justification—not a numeric guess.

## Metric Set (Unique Dimensions)

The following **ten metrics** are intentionally distinct:


| #   | Metric                               | What it measures (one line)                             |
| --- | ------------------------------------ | ------------------------------------------------------- |
| 1   | Hook & Opening Impact                | Whether the opener earns attention before “See more”    |
| 2   | Readability & Scannability           | Ease of scanning: pacing, whitespace, sentence clarity  |
| 3   | Structure & Logical Flow             | Clear progression of ideas without confusion            |
| 4   | Completeness & Narrative Arc         | Beginning–middle–end; sense of resolution               |
| 5   | Value & Actionability                | Useful insight, lesson, or takeaway for the reader      |
| 6   | Specificity & Credibility            | Concrete detail, examples, numbers vs vague claims      |
| 7   | Authenticity & Voice                 | Honest human tone; credible personality; not generic    |
| 8   | Persuasive Framing & Contrast        | Tension, juxtaposition, reframes that aid comprehension |
| 9   | Language Mechanics                   | Grammar, spelling, punctuation, clean phrasing          |
| 10  | Call to Action & Conversation Design | Invitation to engage that fits the post                 |


**Consolidation note:** Source lists such as “easy to read,” “whitespace,” and “short paragraphs” roll into **Readability & Scannability**. “Clarity and coherency” from the sample maps primarily to **Structure & Logical Flow**, with mechanics separated into **Language Mechanics**.

---

## Per-Metric Definitions and Evaluation Criteria

### 1. Hook & Opening Impact

**Definition:** Strength of the **first ~2–3 lines** in creating curiosity, relevance, or tension—without relying on clickbait.

**High-quality signals**

- Hooks that challenge an assumption, name a sharp problem, or promise a clear payoff.
- Curiosity **without** giving everything away; reader incentive to expand “See more.”
- Opening reads well **out loud** as something that could stop a scroll.

**Low-quality / risk signals**

- Slow throat-clearing, greetings-as-hooks, or definitions-first openings.
- Vague hype (“game changer”) without substance in the hook.
- Misleading or bait-and-switch openings.

**Prompt-style checks for the LLM**

- Would a busy reader stop within ~5 seconds?
- Does the hook align with the body’s delivered value?

---

### 2. Readability & Scannability

**Definition:** How quickly a reader can understand chunks of meaning—via **short paragraphs**, breathing room, simple language, and optional bullets/lists when they clarify.

**High-quality signals**

- Predominantly **one-to-two sentence** paragraphs where appropriate.
- Minimal jargon; terms explained when niche.
- Lists/bullets used to **reduce cognitive load**, not decoration.

**Low-quality / risk signals**

- Dense walls of text; giant paragraphs.
- Over-compressed lists without framing sentences.
- Needlessly complex sentences hiding simple ideas.

**Prompt-style checks for the LLM**

- Are ideas packaged for scanning on mobile?
- Would splitting paragraphs reduce friction?

---

### 3. Structure & Logical Flow

**Definition:** Logical ordering of ideas; connectors between sections; clarity of the argument or story.

**High-quality signals**

- Clear sequence (setup → development → payoff), even if implicit.
- Transitions that orient the reader without waffle.
- One dominant idea with coherent supporting points.

**Low-quality / risk signals**

- Jumps that lose readers; tangents without payoff.
- Repeated ideas without progression.
- Unclear “why now” or “why this matters” framing.

**Prompt-style checks for the LLM**

- Can you summarize the post as a chain of claims/steps without gaps?
- Does each paragraph earn its place?

---

### 4. Completeness & Narrative Arc

**Definition:** Whether the post feels **whole**: setup lands, middle develops, ending resolves tension or intent—not necessarily long.

**High-quality signals**

- Satisfying conclusion aligned with the hook’s promise.
- No abrupt drop-off; reader understands what changed or what to believe/do.
- Emotional or intellectual arc feels intentional.

**Low-quality / risk signals**

- Ends mid-thought or introduces new threads at the close.
- Hook promises content the body never delivers.

**Prompt-style checks for the LLM**

- If you delete the last paragraph, does the post feel broken?
- Does the ending match the opening contract?

---

### 5. Value & Actionability

**Definition:** The reader walks away with something **useful**: a lesson, model, checklist mindset, reframing, or concrete recommendation.

**High-quality signals**

- Clear takeaway stated or strongly implied.
- “So what” is answered for a professional audience.
- Practical guidance where the post promises utility.

**Low-quality / risk signals**

- Pure clichés without operational detail.
- Advice without rationale or context for application.

**Prompt-style checks for the LLM**

- What is the single clearest takeaway in one sentence?
- Could a reader apply this tomorrow?

---

### 6. Specificity & Credibility

**Definition:** Use of **concrete examples**, metrics, timelines, named contexts (without violating privacy), or illustrative scenarios—rather than generic assertions.

**High-quality signals**

- Numbers, ranges, or comparisons where relevant (“receipts”).
- Specific behaviors, tools, situations, or outcomes.
- Credibility built through detail, not authority claims alone.

**Low-quality / risk signals**

- Repeated abstract virtues (“always innovate”) without illustration.
- Suspicious precision or unverifiable claims stated as facts.

**Prompt-style checks for the LLM**

- Could vague sentences be strengthened with one concrete detail?
- Are quantitative claims appropriately framed (estimate vs measured)?

---

### 7. Authenticity & Voice

**Definition:** The post sounds **human**, grounded, and aligned with a coherent persona—honesty and proportionate emotion supported by context.

**High-quality signals**

- Distinct voice; avoids sterile corporate boilerplate when sharing lived insight.
- Appropriate vulnerability or conviction tied to examples.
- Values-forward framing where relevant (care, principle, service)—shown, not lectured.

**Low-quality / risk signals**

- Generic influencer cadence with no personal anchors.
- Performative emotion without substance.

**Prompt-style checks for the LLM**

- Would this read as interchangeable with hundreds of other posts?
- Does emotion match evidence?

---

### 8. Persuasive Framing & Contrast

**Definition:** Use of **contrast**, comparisons, or reframes that sharpen understanding (e.g., assumption vs reality, narrative vs data).

**High-quality signals**

- Clean juxtaposition that clarifies stakes or insight.
- Reframes that simplify a complex idea.

**Low-quality / risk signals**

- Straw-man comparisons; divisive framing without productive aim.
- Contrast for drama that obscures truth.

**Prompt-style checks for the LLM**

- Does contrast serve clarity or only spectacle?
- Could the idea survive without the contrast device?

---

### 9. Language Mechanics

**Definition:** Grammar, spelling, punctuation, capitalization consistency, and sentence hygiene—credibility details that reduce distraction.

**High-quality signals**

- Clean drafting; varied sentences where appropriate.
- Punctuation supports clarity (especially lists and clauses).

**Low-quality / risk signals**

- Errors that undermine professionalism or create ambiguity.
- Run-ons that obscure meaning.

**Prompt-style checks for the LLM**

- Flag **specific** fixes (phrase-level), not vague “proofread more.”

---

### 10. Call to Action & Conversation Design

**Definition:** How well the post invites **meaningful engagement** (comments, reflection, saves) in a way that fits the content—not bolted-on spam.

**High-quality signals**

- Specific, easy-to-answer question or prompt.
- CTA matches post tone and avoids begging for engagement.
- Build-up creates natural invitation.

**Low-quality / risk signals**

- Missing engagement path when the post strongly implies one.
- Generic “Agree?” prompts without substance.

**Prompt-style checks for the LLM**

- Is there a natural next step for the reader?
- If no CTA is intended, is the ending still deliberate?

---

## LLM Output Contract (Per Metric)

For **each** metric (unless marked `n/a`):


| Field          | Type          | Guidance                                                     |
| -------------- | ------------- | ------------------------------------------------------------ |
| `metricId`     | string        | Stable identifier, e.g. `hook_opening_impact`                |
| `score`        | number | null | Integer **0–10**, or `null` if `n/a`                         |
| `summary`      | string        | **2–4 sentences** integrating judgment + key reasoning       |
| `strengths`    | string[]      | 0–4 bullets: **specific** positives grounded in the post     |
| `improvements` | string[]      | 0–4 bullets: **specific** actionable fixes                   |
| `confidence`   | enum          | `high` | `medium` | `low` — based on text ambiguity / length |


### Optional rollup

- `**overallScore`**: Weighted average of numeric metrics (exclude `n/a`), using product-defined weights in implementation—not fixed here.
- `**overallSummary**`: One short paragraph reflecting dominant strengths and top fixes.

### Tone for UI copy

The sample used a friendly headline (“Good! …”). Product copy may vary; the LLM should remain **professional**, avoid emoji unless product specifies it, and prioritize **actionable** critique.

---

## Mapping from Source Concepts


| Source theme                   | Maps to metric(s)                                    |
| ------------------------------ | ---------------------------------------------------- |
| 5-second test / strong opening | Hook & Opening Impact                                |
| Whitespace, short paragraphs   | Readability & Scannability                           |
| Structure, lists/bullets       | Readability & Scannability; Structure & Logical Flow |
| Value-driven / useful / teach  | Value & Actionability                                |
| Data hooks / receipts          | Specificity & Credibility                            |
| Emotion / honesty              | Authenticity & Voice                                 |
| Contrast wins                  | Persuasive Framing & Contrast                        |
| Voice is everything            | Authenticity & Voice                                 |
| Grounded in values             | Authenticity & Voice                                 |
| Clarity and coherency (sample) | Structure & Logical Flow                             |
| Easy to read (sample)          | Readability & Scannability                           |
| Completeness (sample)          | Completeness & Narrative Arc                         |
| Originality (sample)           | Authenticity & Voice; Specificity & Credibility      |
| Grammar (sample)               | Language Mechanics                                   |
| Hook quality (sample)          | Hook & Opening Impact                                |
| Call-to-action (sample)        | Call to Action & Conversation Design                 |


---

## Implementation Notes (Forward-Looking)

- **Input**: Preserve line breaks if evaluating above-the-fold behavior; otherwise approximate first lines by sentence boundaries.
- **Calibration**: Run golden-set posts with human-rated anchors per metric to reduce drift.
- **Safety**: Flag harmful, deceptive, or confidential-content risks in a separate moderation channel—not as “quality style.”

---

## Revision History


| Version | Date       | Notes                                                               |
| ------- | ---------- | ------------------------------------------------------------------- |
| 1.0     | 2026-05-16 | Initial metrics and criteria from `Linkedin_post_quality_maker.txt` |


