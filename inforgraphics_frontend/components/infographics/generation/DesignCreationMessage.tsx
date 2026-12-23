"use client";

import { useStrategySessionStore } from "@/stores/strategySessionStore";
import { Loader } from "@/components/ai/loader";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai/reasoning";

type DesignCreationMessageProps = {
  turnId: string;
  isStreaming?: boolean;
};

function isDesignCodeDump(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (t.includes(":root {") || t.includes("<style")) return true;
  if (t.includes("<!DOCTYPE") || t.includes("<html")) return true;
  if (/^\.canvas\s*\{/.test(t) || /^\/\*/.test(t)) return true;
  if (t.length > 280 && (t.includes("{") || t.includes("</div>"))) return true;
  return false;
}

function userFacingDesignText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || isDesignCodeDump(trimmed)) return null;
  if (trimmed.length > 400) return null;
  return trimmed;
}

export function DesignCreationMessage({
  turnId,
  isStreaming = false,
}: DesignCreationMessageProps) {
  const rawText = useStrategySessionStore((s) => s.assistantDeltas[turnId] ?? "");
  const rawReasoning = useStrategySessionStore(
    (s) => s.reasoningDeltas[turnId] ?? ""
  );
  const phase = useStrategySessionStore((s) => s.phase);

  const reasoning = isDesignCodeDump(rawReasoning)
    ? "Layout and styling plan applied on the canvas."
    : rawReasoning;

  const text = userFacingDesignText(rawText);
  const hasReasoning = reasoning.trim().length > 0;
  const isReasoningPhase = isStreaming && !text;
  const isWaiting =
    phase === "design" && isStreaming && !hasReasoning && !text;

  return (
    <div className="space-y-3">
      {isWaiting ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader size={16} />
          <span className="text-sm">Designing your infographic…</span>
        </div>
      ) : null}

      {hasReasoning ? (
        <Reasoning defaultOpen={false} isStreaming={isReasoningPhase}>
          <ReasoningTrigger />
          <ReasoningContent>{reasoning}</ReasoningContent>
        </Reasoning>
      ) : isReasoningPhase ? (
        <Reasoning defaultOpen isStreaming>
          <ReasoningTrigger />
        </Reasoning>
      ) : null}

      {isStreaming && !text ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader size={16} />
          <span className="text-sm">Applying styles to canvas…</span>
        </div>
      ) : null}

      {text ? (
        <p className="text-sm text-muted-foreground">{text}</p>
      ) : null}

      {phase === "done" && !isStreaming ? (
        <p className="text-sm text-muted-foreground">
          Design applied to canvas — refine in the editor or reconfigure structure
          in chat.
        </p>
      ) : null}
    </div>
  );
}
