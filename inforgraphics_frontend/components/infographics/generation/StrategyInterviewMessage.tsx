"use client";

import { useStrategySessionStore } from "@/stores/strategySessionStore";
import { Loader } from "@/components/ai/loader";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "@/components/ai/reasoning";
import { Streamdown } from "streamdown";
import { DesignCreationMessage } from "@/components/infographics/generation/DesignCreationMessage";
import { StructureDesignConfirmation } from "@/components/infographics/generation/StructureDesignConfirmation";
import type { StrategyAgreementSection } from "@/types/agentsV2Events";

const EMPTY_SECTIONS: StrategyAgreementSection[] = [];

type StrategyInterviewMessageProps = {
  turnId: string;
  runId: string;
  isStreaming?: boolean;
  onRegenerate?: () => void;
  onApproveStructure?: () => void;
  onReconfigureStructure?: () => void;
};

function AgreementSectionsPanel({
  sections,
  title,
}: {
  sections: StrategyAgreementSection[];
  title?: string | null;
}) {
  if (!sections.length) return null;

  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/30 px-3 py-2">
      <p className="text-sm font-medium text-foreground">
        {title ? `Structure: ${title}` : "Proposed structure"}
      </p>
      <div className="space-y-3">
        {sections.map((section) => (
          <div key={section.id} className="space-y-1">
            <p className="text-sm font-medium text-foreground">{section.title}</p>
            {section.columns && section.columns.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {section.columns.map((col, idx) => (
                  <div key={`${section.id}-col-${idx}`}>
                    {col.label ? (
                      <p className="text-xs font-medium text-muted-foreground">
                        {col.label}
                      </p>
                    ) : null}
                    <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                      {(col.bullets ?? []).map((bullet, bi) => (
                        <li key={`${section.id}-${idx}-${bi}`}>{bullet}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                {section.bullets.map((bullet, bi) => (
                  <li key={`${section.id}-${bi}`}>{bullet}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function StrategyInterviewMessage({
  turnId,
  runId: _runId,
  isStreaming = false,
  onRegenerate: _onRegenerate,
  onApproveStructure,
  onReconfigureStructure,
}: StrategyInterviewMessageProps) {
  const text = useStrategySessionStore((s) => s.assistantDeltas[turnId] ?? "");
  const reasoning = useStrategySessionStore(
    (s) => s.reasoningDeltas[turnId] ?? ""
  );
  const phase = useStrategySessionStore((s) => s.phase);
  const designTurnId = useStrategySessionStore((s) => s.designTurnId);
  const streamingTurnId = useStrategySessionStore((s) => s.streamingTurnId);
  const isApproved = useStrategySessionStore(
    (s) => s.structureApprovalByTurn[turnId]?.approved === true
  );
  const sections =
    useStrategySessionStore((s) => s.agreementSectionsByTurn[turnId]) ??
    EMPTY_SECTIONS;
  const wireframeTitle = useStrategySessionStore(
    (s) => s.wireframeTitleByTurn[turnId] ?? null
  );

  const showDesignProgress =
    isApproved &&
    designTurnId &&
    (phase === "design" || phase === "done" || phase === "error");

  const hasReasoning = reasoning.trim().length > 0;
  const hasText = text.trim().length > 0;
  const isReasoningPhase = isStreaming && !hasText;
  const isTextPhase = isStreaming && hasText;
  const isWaiting =
    phase === "interview" && isStreaming && !hasReasoning && !hasText && sections.length === 0;
  const showReasoning = hasReasoning || isReasoningPhase;

  return (
    <div className="space-y-3">
      {isWaiting ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader size={16} />
          <span className="text-sm">Analyzing your brief…</span>
        </div>
      ) : null}

      {showReasoning ? (
        <Reasoning
          defaultOpen={isReasoningPhase && !hasReasoning}
          isStreaming={isReasoningPhase}
        >
          <ReasoningTrigger />
          {hasReasoning ? (
            <ReasoningContent>{reasoning}</ReasoningContent>
          ) : null}
        </Reasoning>
      ) : null}

      {hasText ? (
        <div className="text-sm leading-relaxed text-foreground">
          <Streamdown className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            {text}
          </Streamdown>
          {isTextPhase ? <span className="animate-pulse">▊</span> : null}
        </div>
      ) : null}

      <AgreementSectionsPanel sections={sections} title={wireframeTitle} />

      {sections.length > 0 && onApproveStructure && onReconfigureStructure ? (
        <StructureDesignConfirmation
          turnId={turnId}
          isStreaming={isStreaming}
          onApprove={onApproveStructure}
          onReconfigure={onReconfigureStructure}
          onRetryDesign={onApproveStructure}
        />
      ) : null}

      {showDesignProgress ? (
        <DesignCreationMessage
          turnId={designTurnId}
          isStreaming={phase === "design" && streamingTurnId === designTurnId}
        />
      ) : null}
    </div>
  );
}
