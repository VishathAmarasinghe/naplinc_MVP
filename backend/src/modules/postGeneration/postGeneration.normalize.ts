import {
  CONTENT_STYLES,
  EMOJI_POLICIES,
  GOALS,
  HASHTAG_POLICIES,
  LENGTHS,
  TONES,
} from './postGeneration.constants';
import type { NormalizedTextPostIntake, TextPostIntakeRaw } from './postGeneration.types';

function toLines(input: string | string[] | undefined): string[] {
  if (input === undefined) return [];
  if (Array.isArray(input)) {
    return input.map((s) => String(s).trim()).filter(Boolean);
  }
  return String(input)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveTopic(raw: TextPostIntakeRaw): string {
  const idea = typeof raw.idea === 'string' ? raw.idea.trim() : '';
  const topic = typeof raw.topic === 'string' ? raw.topic.trim() : '';
  return idea || topic;
}

export function normalizeTextPostIntake(raw: TextPostIntakeRaw): NormalizedTextPostIntake {
  const topic = resolveTopic(raw);
  if (!topic) {
    throw new Error('Invalid intake: idea is required');
  }
  if (topic.length > 8000) {
    throw new Error('Invalid intake: topic is too long');
  }

  const tone = typeof raw.tone === 'string' ? raw.tone.trim() : '';
  if (!tone || !TONES.has(tone)) {
    throw new Error('Invalid intake: unknown or missing tone');
  }

  const contentStyle = typeof raw.contentStyle === 'string' ? raw.contentStyle.trim() : '';
  if (!contentStyle || !CONTENT_STYLES.has(contentStyle)) {
    throw new Error('Invalid intake: unknown or missing contentStyle');
  }

  let goal: string | null = null;
  if (raw.goal !== undefined && raw.goal !== null && String(raw.goal).trim() !== '') {
    const g = String(raw.goal).trim();
    if (!GOALS.has(g)) {
      throw new Error('Invalid intake: unknown goal');
    }
    goal = g;
  }

  const lengthRaw = raw.length ? String(raw.length).trim() : 'medium';
  if (!LENGTHS.has(lengthRaw)) {
    throw new Error('Invalid intake: unknown length');
  }
  const length = lengthRaw as 'short' | 'medium' | 'long';

  const locale = raw.locale && String(raw.locale).trim() ? String(raw.locale).trim() : 'en-US';

  const emojiPolicyRaw = raw.emojiPolicy ? String(raw.emojiPolicy).trim() : 'minimal';
  if (!EMOJI_POLICIES.has(emojiPolicyRaw)) {
    throw new Error('Invalid intake: unknown emojiPolicy');
  }
  const emojiPolicy = emojiPolicyRaw as 'none' | 'minimal' | 'normal';

  const hashtagPolicyRaw = raw.hashtagPolicy ? String(raw.hashtagPolicy).trim() : 'few';
  if (!HASHTAG_POLICIES.has(hashtagPolicyRaw)) {
    throw new Error('Invalid intake: unknown hashtagPolicy');
  }
  const hashtagPolicy = hashtagPolicyRaw as 'none' | 'few' | 'normal';

  const audience = raw.audience && String(raw.audience).trim() ? String(raw.audience).trim() : undefined;
  const cta = raw.cta && String(raw.cta).trim() ? String(raw.cta).trim() : undefined;

  const templateId =
    typeof raw.templateId === 'string' && raw.templateId.trim() ? raw.templateId.trim() : undefined;

  return {
    topic,
    tone,
    contentStyle,
    audience,
    goal,
    length,
    locale,
    mustInclude: toLines(raw.mustInclude),
    mustAvoid: toLines(raw.mustAvoid),
    sourceContext: toLines(raw.sourceContext),
    cta,
    emojiPolicy,
    hashtagPolicy,
    templateId,
  };
}
