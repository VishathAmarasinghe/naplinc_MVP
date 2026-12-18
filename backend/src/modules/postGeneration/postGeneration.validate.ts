import type { NormalizedTextPostIntake, ValidationResult, WriterOutput } from './postGeneration.types';

const MAX_CHARS = 3000;

function countHashtags(text: string): number {
  const matches = text.match(/#[\p{L}\p{N}_]+/gu);
  return matches ? matches.length : 0;
}

function countEmojis(text: string): number {
  const re =
    /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|\p{Extended_Pictographic}/gu;
  const m = text.match(re);
  return m ? m.length : 0;
}

function includesInsensitive(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function validatePostText(post: WriterOutput, intake: NormalizedTextPostIntake): ValidationResult {
  const issues: string[] = [];
  const text = post.post_text;

  if (text.length < 40) {
    issues.push('Post is very short (under 40 characters).');
  }
  if (text.length > MAX_CHARS) {
    issues.push(`Post exceeds ${MAX_CHARS} characters.`);
  }

  const hashtags = countHashtags(text);
  if (intake.hashtagPolicy === 'none' && hashtags > 0) {
    issues.push('Hashtag policy is none but hashtags were found.');
  }
  if (intake.hashtagPolicy === 'few' && hashtags > 5) {
    issues.push('Hashtag policy is few but more than five hashtags were found.');
  }

  const emojis = countEmojis(text);
  if (intake.emojiPolicy === 'none' && emojis > 0) {
    issues.push('Emoji policy is none but emojis were found.');
  }
  if (intake.emojiPolicy === 'minimal' && emojis > 1) {
    issues.push('Emoji policy is minimal but more than one emoji was found.');
  }

  /** Short user-requested phrases only; long blocks are sourceContext, not literal copy requirements. */
  const MUST_INCLUDE_LITERAL_MAX = 120;
  for (const phrase of intake.mustInclude) {
    if (phrase.length > MUST_INCLUDE_LITERAL_MAX) continue;
    if (!includesInsensitive(text, phrase)) {
      issues.push(`Missing must-include phrase: "${phrase.slice(0, 80)}${phrase.length > 80 ? '…' : ''}"`);
    }
  }
  for (const phrase of intake.mustAvoid) {
    if (includesInsensitive(text, phrase)) {
      issues.push(`Found must-avoid phrase: "${phrase.slice(0, 80)}${phrase.length > 80 ? '…' : ''}"`);
    }
  }

  return { ok: issues.length === 0, issues };
}
