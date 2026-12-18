import { nanoid } from 'nanoid';
import type { PostBrief, PostBriefItem, PostBriefItemKind } from './documentsTypes';
import { TRANSFORMATION_INTENT_OPTIONS } from './documentsConstants';

export function createBriefItem(
  kind: PostBriefItemKind,
  text: string,
  sourceLabel: string
): PostBriefItem {
  return { id: nanoid(), kind, text: text.trim(), sourceLabel };
}

export function briefHasContent(brief: PostBrief): boolean {
  return Boolean(brief.direction) || brief.items.length > 0;
}

export function briefItemCount(brief: PostBrief): number {
  return (brief.direction ? 1 : 0) + brief.items.length;
}

export function isTextInBrief(brief: PostBrief | null | undefined, text: string): boolean {
  if (!brief) return false;
  const normalized = text.trim().toLowerCase();
  if (brief.direction?.trim().toLowerCase() === normalized) return true;
  return brief.items.some((item) => item.text.trim().toLowerCase() === normalized);
}

export function addToPostBrief(
  brief: PostBrief,
  kind: PostBriefItemKind,
  text: string,
  sourceLabel: string
): { brief: PostBrief; added: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { brief, added: false };
  if (isTextInBrief(brief, trimmed)) return { brief, added: false };

  if (kind === 'angle') {
    return {
      brief: { ...brief, direction: trimmed },
      added: true,
    };
  }

  return {
    brief: {
      ...brief,
      items: [...brief.items, createBriefItem(kind, trimmed, sourceLabel)],
    },
    added: true,
  };
}

export function removeBriefItem(brief: PostBrief, id: string): PostBrief {
  return {
    ...brief,
    items: brief.items.filter((item) => item.id !== id),
  };
}

export function clearBriefDirection(brief: PostBrief): PostBrief {
  return { ...brief, direction: null };
}

export function composeInstructionFromBrief(brief: PostBrief): string {
  const lines: string[] = [];

  if (brief.direction) {
    lines.push(`Post direction: ${brief.direction}`);
  }

  const points = brief.items.map((item) => item.text).filter(Boolean);
  if (points.length > 0) {
    lines.push('', 'Key points to include:');
    for (const point of points) {
      lines.push(`- ${point}`);
    }
  }

  if (lines.length === 0) {
    return 'Write a LinkedIn post based on the analyzed documents and strongest insights.';
  }

  lines.push('', 'Write a clear, engaging LinkedIn post using the points above.');
  return lines.join('\n');
}

function intentValueToLabel(value: string): string {
  return TRANSFORMATION_INTENT_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function suggestIntentFromBrief(brief: PostBrief): string {
  const direction = brief.direction?.toLowerCase() ?? '';
  if (direction.includes('educational') || direction.includes('breakdown')) {
    return intentValueToLabel('educational');
  }
  if (direction.includes('story') || direction.includes('founder')) {
    return intentValueToLabel('storytelling');
  }
  if (direction.includes('contrarian') || direction.includes('opinion')) {
    return intentValueToLabel('contrarian');
  }
  if (direction.includes('summary') || direction.includes('professional')) {
    return intentValueToLabel('professional_summary');
  }
  if (direction.includes('personal') || direction.includes('insight')) {
    return intentValueToLabel('personal_insight');
  }
  return intentValueToLabel(TRANSFORMATION_INTENT_OPTIONS[0]?.value ?? 'thought_leadership');
}

export function briefPreviewLine(brief: PostBrief): string | null {
  if (!briefHasContent(brief)) return null;
  const parts: string[] = [];
  if (brief.direction) parts.push(brief.direction);
  if (brief.items.length > 0) {
    parts.push(`${brief.items.length} point${brief.items.length === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}
