/**
 * Post format templates (hub "Popular post formats") — server-side validation,
 * topic composition fallback, and agent prompt addenda.
 */

export const POST_TEMPLATE_SOURCE = 'post_template' as const;

export type PostTemplateId =
  | 'book-learnings'
  | 'recent-learning'
  | 'tool-love'
  | 'recent-struggle'
  | 'tips-topic';

export type PostTemplateFieldBag = Record<string, unknown>;

function asTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function assertLength(
  field: string,
  value: string,
  min: number,
  max: number
): void {
  if (value.length < min) {
    throw new Error(`Invalid intake: ${field} is required (${min}+ characters).`);
  }
  if (value.length > max) {
    throw new Error(`Invalid intake: ${field} is too long (max ${max} characters).`);
  }
}

export function validateBookLearningsTemplateFields(fields: PostTemplateFieldBag): void {
  assertLength('bookTitle', asTrimmed(fields.bookTitle), 2, 120);
  assertLength('author', asTrimmed(fields.author), 2, 80);
  assertLength('keyTakeaways', asTrimmed(fields.keyTakeaways), 40, 2000);
}

export function validateRecentLearningTemplateFields(fields: PostTemplateFieldBag): void {
  assertLength('whatYouLearned', asTrimmed(fields.whatYouLearned), 30, 1500);
  assertLength('howYouLearnedIt', asTrimmed(fields.howYouLearnedIt), 5, 200);
  const why = asTrimmed(fields.whyItMatters);
  if (why.length > 1000) {
    throw new Error('Invalid intake: whyItMatters is too long (max 1000 characters).');
  }
  const advice = asTrimmed(fields.adviceForReader);
  if (advice.length > 1000) {
    throw new Error('Invalid intake: adviceForReader is too long (max 1000 characters).');
  }
}

export function validateToolLoveTemplateFields(fields: PostTemplateFieldBag): void {
  assertLength('toolName', asTrimmed(fields.toolName), 2, 80);
  assertLength('whatItDoes', asTrimmed(fields.whatItDoes), 20, 500);
  assertLength('howYouUseIt', asTrimmed(fields.howYouUseIt), 30, 1000);
  const who = asTrimmed(fields.whoShouldTryIt);
  if (who.length > 200) {
    throw new Error('Invalid intake: whoShouldTryIt is too long (max 200 characters).');
  }
  const limit = asTrimmed(fields.limitation);
  if (limit.length > 300) {
    throw new Error('Invalid intake: limitation is too long (max 300 characters).');
  }
  const cta = asTrimmed(fields.cta);
  if (cta.length > 200) {
    throw new Error('Invalid intake: cta is too long (max 200 characters).');
  }
}

export function validateRecentStruggleTemplateFields(fields: PostTemplateFieldBag): void {
  assertLength('struggle', asTrimmed(fields.struggle), 40, 1500);
  assertLength('whatYouLearned', asTrimmed(fields.whatYouLearned), 30, 1000);
  const beforeAfter = asTrimmed(fields.beforeAfter);
  if (beforeAfter.length > 1000) {
    throw new Error('Invalid intake: beforeAfter is too long (max 1000 characters).');
  }
  const advice = asTrimmed(fields.advice);
  if (advice.length > 1000) {
    throw new Error('Invalid intake: advice is too long (max 1000 characters).');
  }
}

const TIPS_TOPIC_AUDIENCE_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);

function countTipLines(tips: string): number {
  return tips
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean).length;
}

export function validateTipsTopicTemplateFields(fields: PostTemplateFieldBag): void {
  assertLength('topic', asTrimmed(fields.topic), 3, 120);
  const tips = asTrimmed(fields.tips);
  if (tips.length < 50) {
    throw new Error('Invalid intake: tips is required (50+ characters).');
  }
  if (tips.length > 2000) {
    throw new Error('Invalid intake: tips is too long (max 2000 characters).');
  }
  if (countTipLines(tips) < 3) {
    throw new Error('Invalid intake: tips must include at least 3 lines.');
  }
  const level = asTrimmed(fields.audienceLevel);
  if (level && !TIPS_TOPIC_AUDIENCE_LEVELS.has(level)) {
    throw new Error('Invalid intake: audienceLevel must be beginner, intermediate, or advanced.');
  }
  const mistake = asTrimmed(fields.mistakeToAvoid);
  if (mistake.length > 300) {
    throw new Error('Invalid intake: mistakeToAvoid is too long (max 300 characters).');
  }
}

export function composeBookLearningsTopic(fields: PostTemplateFieldBag): string {
  const lines = [
    'Format: Book learnings LinkedIn post',
    '',
    `Book: "${asTrimmed(fields.bookTitle)}" by ${asTrimmed(fields.author)}`,
    `Audience: ${asTrimmed(fields.whoItsFor) || 'Professional audience on LinkedIn'}`,
    '',
    'Key takeaways:',
    asTrimmed(fields.keyTakeaways),
    '',
    `Personal angle: ${asTrimmed(fields.personalAngle) || 'N/A'}`,
    `Quote to include: ${asTrimmed(fields.favoriteQuote) || 'N/A'}`,
  ];
  const cta = asTrimmed(fields.cta);
  if (cta) lines.push('', `Preferred CTA: ${cta}`);
  return lines.join('\n');
}

export function composeRecentLearningTopic(fields: PostTemplateFieldBag): string {
  const lines = [
    'Format: Recent learning LinkedIn post',
    '',
    'What I learned:',
    asTrimmed(fields.whatYouLearned),
    '',
    `How I learned it: ${asTrimmed(fields.howYouLearnedIt)}`,
    '',
    `Why it matters: ${asTrimmed(fields.whyItMatters) || 'N/A'}`,
    `Advice for others: ${asTrimmed(fields.adviceForReader) || 'N/A'}`,
  ];
  return lines.join('\n');
}

export function composeToolLoveTopic(fields: PostTemplateFieldBag): string {
  const lines = [
    'Format: Tool recommendation LinkedIn post',
    '',
    `Tool: ${asTrimmed(fields.toolName)}`,
    '',
    'What it does:',
    asTrimmed(fields.whatItDoes),
    '',
    'How I use it:',
    asTrimmed(fields.howYouUseIt),
    '',
    `Who should try it: ${asTrimmed(fields.whoShouldTryIt) || 'N/A'}`,
    `Honest limitation: ${asTrimmed(fields.limitation) || 'N/A'}`,
  ];
  const cta = asTrimmed(fields.cta);
  if (cta) lines.push('', `Preferred CTA: ${cta}`);
  return lines.join('\n');
}

export function composeRecentStruggleTopic(fields: PostTemplateFieldBag): string {
  const lines = [
    'Format: Recent struggle LinkedIn post',
    '',
    'What went wrong:',
    asTrimmed(fields.struggle),
    '',
    'What I learned:',
    asTrimmed(fields.whatYouLearned),
    '',
    `Before / after: ${asTrimmed(fields.beforeAfter) || 'N/A'}`,
    `Advice for others: ${asTrimmed(fields.advice) || 'N/A'}`,
  ];
  return lines.join('\n');
}

export function composeTipsTopicTopic(fields: PostTemplateFieldBag): string {
  const level = asTrimmed(fields.audienceLevel);
  const levelLabel =
    level === 'beginner'
      ? 'Beginner'
      : level === 'intermediate'
        ? 'Intermediate'
        : level === 'advanced'
          ? 'Advanced'
          : 'N/A';

  const lines = [
    'Format: Tips on a topic LinkedIn post',
    '',
    `Topic: ${asTrimmed(fields.topic)}`,
    '',
    'Tips:',
    asTrimmed(fields.tips),
    '',
    `Audience level: ${levelLabel}`,
    `Common mistake to avoid: ${asTrimmed(fields.mistakeToAvoid) || 'N/A'}`,
  ];
  return lines.join('\n');
}

const TEMPLATE_COMPOSE: Record<PostTemplateId, (fields: PostTemplateFieldBag) => string> = {
  'book-learnings': composeBookLearningsTopic,
  'recent-learning': composeRecentLearningTopic,
  'tool-love': composeToolLoveTopic,
  'recent-struggle': composeRecentStruggleTopic,
  'tips-topic': composeTipsTopicTopic,
};

const TEMPLATE_VALIDATE: Record<PostTemplateId, (fields: PostTemplateFieldBag) => void> = {
  'book-learnings': validateBookLearningsTemplateFields,
  'recent-learning': validateRecentLearningTemplateFields,
  'tool-love': validateToolLoveTemplateFields,
  'recent-struggle': validateRecentStruggleTemplateFields,
  'tips-topic': validateTipsTopicTemplateFields,
};

export function isPostTemplateId(value: string): value is PostTemplateId {
  return (
    value === 'book-learnings' ||
    value === 'recent-learning' ||
    value === 'tool-love' ||
    value === 'recent-struggle' ||
    value === 'tips-topic'
  );
}

export function resolvePostTemplateTopic(
  templateId: PostTemplateId,
  fields: PostTemplateFieldBag
): string {
  TEMPLATE_VALIDATE[templateId](fields);
  return TEMPLATE_COMPOSE[templateId](fields);
}

export function validatePostTemplateIntake(record: Record<string, unknown>): void {
  const source = asTrimmed(record.source);
  if (source !== POST_TEMPLATE_SOURCE) return;

  const templateId = asTrimmed(record.templateId);
  if (!isPostTemplateId(templateId)) {
    throw new Error('Invalid intake: unknown templateId');
  }

  const fields =
    record.templateFields && typeof record.templateFields === 'object'
      ? (record.templateFields as PostTemplateFieldBag)
      : {};

  TEMPLATE_VALIDATE[templateId](fields);
}

export function enrichPostTemplateIntake(record: Record<string, unknown>): void {
  const source = asTrimmed(record.source);
  if (source !== POST_TEMPLATE_SOURCE) return;

  const templateId = asTrimmed(record.templateId);
  if (!isPostTemplateId(templateId)) return;

  const fields =
    record.templateFields && typeof record.templateFields === 'object'
      ? (record.templateFields as PostTemplateFieldBag)
      : {};

  const composed = resolvePostTemplateTopic(templateId, fields);
  record.topic = composed;
  record.idea = composed;
}

export function getPostTemplateBriefAddendum(templateId: PostTemplateId | null | undefined): string {
  if (!templateId) return '';
  switch (templateId) {
    case 'book-learnings':
      return `
POST FORMAT: Book learnings
- Hook with a relatable problem or insight from the book (not "I just finished reading…" clichés).
- Brief context: book title + author once; why it matters to the audience.
- Deliver 2–5 scannable takeaways (bullets or very short paragraphs).
- Include personal application if provided in the topic.
- Close with a soft CTA aligned to authority/engagement.`;
    case 'recent-learning':
      return `
POST FORMAT: Recent learning
- Open with the insight or surprise — lead with what changed in your thinking.
- Explain how you learned it (course, project, mistake, mentor, etc.) in one beat.
- Why it matters for the reader (optional field in topic).
- Practical advice others can use (optional).
- Conversational, first-person; story → lesson arc; encourage comments.`;
    case 'tool-love':
      return `
POST FORMAT: Tool you love
- Hook with the problem this tool solves for you (not a generic product review).
- Name the tool once early; explain what it does in plain language.
- Show how you use it with concrete workflow steps or bullets (listicle-friendly).
- Include who should try it and one honest limitation if provided — builds trust.
- End with engagement CTA (question or invite to share their stack).`;
    case 'recent-struggle':
      return `
POST FORMAT: Recent struggle
- Open in the moment of tension — what went wrong and why it stung (vulnerable but professional).
- Tell the story with specificity; avoid vague "things were hard" without details.
- Pivot clearly to what you learned — the lesson is the payoff.
- Optional before/after and advice for others if provided in the topic.
- Reflective, candid tone; invite community ("has this happened to you?").`;
    case 'tips-topic':
      return `
POST FORMAT: Tips on a topic
- Hook with why this topic matters now — promise practical value upfront.
- Deliver tips as scannable bullets or numbered list (one idea per line from the topic).
- Match depth to audience level if provided (beginner vs advanced).
- Include the common mistake to avoid if provided — contrast builds authority.
- Authoritative but approachable; end with a question or invite to share their tips.`;
    default:
      return '';
  }
}

export function getPostTemplateWriterAddendum(templateId: PostTemplateId | null | undefined): string {
  if (!templateId) return '';
  return getPostTemplateBriefAddendum(templateId);
}
