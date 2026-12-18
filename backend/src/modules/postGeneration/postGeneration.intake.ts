import { normalizeTextPostIntake } from './postGeneration.normalize';
import {
  enrichPostTemplateIntake,
  validatePostTemplateIntake,
} from './postGeneration.postTemplates';
import type { NormalizedTextPostIntake, TextPostIntakeRaw } from './postGeneration.types';

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeAudienceField(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    const tags = value.map((item) => String(item).trim()).filter(Boolean);
    return tags.length ? tags.join(', ') : undefined;
  }
  const text = asTrimmedString(value);
  return text || undefined;
}

/**
 * Maps the from-scratch UI body (`idea`, tone, length, audience chips) into canonical intake.
 */
export function parseTextPostIntakeBody(body: unknown): TextPostIntakeRaw {
  if (!body || typeof body !== 'object') {
    throw new Error('Invalid intake: request body must be a JSON object');
  }

  const record = body as Record<string, unknown>;
  validatePostTemplateIntake(record);
  enrichPostTemplateIntake(record);

  const idea = asTrimmedString(record.idea);
  const topic = asTrimmedString(record.topic);
  const resolvedTopic = idea || topic;

  if (!resolvedTopic) {
    throw new Error('Invalid intake: idea is required');
  }

  const tone = asTrimmedString(record.tone);
  if (!tone) {
    throw new Error('Invalid intake: tone is required');
  }

  const length = asTrimmedString(record.length) || 'medium';
  const contentStyle = asTrimmedString(record.contentStyle) || 'hook_insight_cta';

  const raw: TextPostIntakeRaw = {
    topic: resolvedTopic,
    tone,
    contentStyle,
    length,
    audience: normalizeAudienceField(record.audience),
    locale: asTrimmedString(record.locale) || 'en-US',
    emojiPolicy: asTrimmedString(record.emojiPolicy) || 'minimal',
    hashtagPolicy: asTrimmedString(record.hashtagPolicy) || 'few',
  };

  if (record.goal !== undefined && record.goal !== null && String(record.goal).trim() !== '') {
    raw.goal = String(record.goal).trim();
  }
  if (record.cta !== undefined) {
    raw.cta = asTrimmedString(record.cta) || undefined;
  }
  if (record.mustInclude !== undefined) {
    raw.mustInclude = record.mustInclude as string | string[];
  }
  if (record.mustAvoid !== undefined) {
    raw.mustAvoid = record.mustAvoid as string | string[];
  }
  if (record.sourceContext !== undefined) {
    raw.sourceContext = record.sourceContext as string | string[];
  }
  if (asTrimmedString(record.source)) {
    raw.source = asTrimmedString(record.source);
  }
  if (asTrimmedString(record.templateId)) {
    raw.templateId = asTrimmedString(record.templateId);
  }
  if (record.templateFields && typeof record.templateFields === 'object') {
    raw.templateFields = record.templateFields as Record<string, unknown>;
  }

  return raw;
}

export function parseAndNormalizeTextPostIntake(body: unknown): NormalizedTextPostIntake {
  return normalizeTextPostIntake(parseTextPostIntakeBody(body));
}
