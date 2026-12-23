import type { CanvasPreset } from "@/types/layoutDocument";
import type { UserBrief } from "@/types/agentsV2Events";

const BULLET_LINE = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/;

export function briefFromChat(
  text: string,
  canvasPreset: CanvasPreset
): UserBrief | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const lines = trimmed.split(/\r?\n/);
  const bullets: string[] = [];
  const topicLines: string[] = [];

  for (const line of lines) {
    const bulletMatch = line.match(BULLET_LINE);
    if (bulletMatch?.[1]) {
      bullets.push(bulletMatch[1].trim());
    } else if (line.trim()) {
      topicLines.push(line.trim());
    }
  }

  const topic = topicLines.join("\n\n").trim() || trimmed;

  return {
    topic,
    canvasPreset,
    ...(bullets.length > 0 ? { bullets } : {}),
  };
}
