"use client";

import {
  BrainIcon,
  CopyIcon,
  HammerIcon,
  LayoutGridIcon,
  PaletteIcon,
  RefreshCcwIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import { Actions, Action } from "@/components/ai/actions";
import { Agent, AgentHeader } from "@/components/ai/agent";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtSearchResult,
  ChainOfThoughtSearchResults,
  ChainOfThoughtStep,
} from "@/components/ai/chain-of-thought";
import { Loader } from "@/components/ai/loader";
import { MessageResponse } from "@/components/ai/message";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "@/components/ai/reasoning";
import { Task, TaskContent, TaskItem, TaskTrigger } from "@/components/ai/task";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai/tool";
import { SectionDraftCard } from "@/components/infographics/generation/SectionDraftCard";
import { toolDisplayTitle } from "@/lib/agentsV2/reducePipelineEvent";
import { usePipelineRunView } from "@/lib/agentsV2/usePipelineRunView";

type PipelineAssistantMessageProps = {
  runId: string;
  onRegenerate?: () => void;
};

export function PipelineAssistantMessage({
  runId,
  onRegenerate,
}: PipelineAssistantMessageProps) {
  const view = usePipelineRunView(runId);

  const sectionList = useMemo(
    () => (view ? Object.values(view.sectionDrafts) : []),
    [view]
  );
  const toolList = useMemo(
    () => (view ? Object.values(view.toolCalls) : []),
    [view]
  );
  const compileList = useMemo(
    () => (view ? Object.values(view.compileTasks) : []),
    [view]
  );

  if (!view) {
    return (
      <MessageResponse>
        Describe the infographic you want to create and I will build it on the canvas.
      </MessageResponse>
    );
  }

  const { phase, isActiveRun } = view;
  const isRunning =
    isActiveRun && phase !== "idle" && phase !== "done" && phase !== "error";

  const cotHeader =
    phase === "compile" || phase === "validate"
      ? "Building layout…"
      : phase === "layout_plan"
        ? "Planning spatial layout…"
        : phase === "done"
          ? "Complete"
          : phase === "error"
            ? "Run failed"
            : "Planning your infographic…";

  return (
    <div className="space-y-3">
      <Agent>
        <AgentHeader name="Naplinc Layout Agent" model="agents-v2" />
      </Agent>

      {(view.reasoningLog || isRunning) && (
        <Reasoning defaultOpen={false} isStreaming={phase === "strategy" && isRunning}>
          <ReasoningTrigger />
          {view.reasoningLog ? (
            <ReasoningContent>{view.reasoningLog}</ReasoningContent>
          ) : null}
        </Reasoning>
      )}

      <ChainOfThought defaultOpen={isRunning || phase === "done"}>
        <ChainOfThoughtHeader>{cotHeader}</ChainOfThoughtHeader>
        <ChainOfThoughtContent>
          <ChainOfThoughtStep
            icon={SearchIcon}
            label="Route intent"
            status={view.cotStepStatuses.route}
          >
            {view.route && (
              <ChainOfThoughtSearchResults>
                {view.route.storyArchetypeLabel && (
                  <ChainOfThoughtSearchResult>
                    {view.route.storyArchetypeLabel}
                  </ChainOfThoughtSearchResult>
                )}
                {view.route.layoutPatternId && (
                  <ChainOfThoughtSearchResult>
                    {view.route.layoutPatternId}
                  </ChainOfThoughtSearchResult>
                )}
              </ChainOfThoughtSearchResults>
            )}
          </ChainOfThoughtStep>

          <ChainOfThoughtStep
            icon={BrainIcon}
            label="Draft sections"
            status={view.cotStepStatuses.draft}
          >
            {toolList
              .filter((t) => t.name === "emit_section_draft")
              .map((tool) => (
                <Tool
                  defaultOpen={tool.state === "input-available"}
                  key={tool.id}
                >
                  <ToolHeader
                    title={toolDisplayTitle(tool.name)}
                    type="tool-invocation"
                    state={tool.state}
                  />
                  <ToolContent>
                    {tool.input !== undefined && (
                      <ToolInput input={tool.input} />
                    )}
                    {tool.output !== undefined && (
                      <ToolOutput errorText={undefined} output={tool.output} />
                    )}
                  </ToolContent>
                </Tool>
              ))}
            <div className="mt-2 space-y-2">
              {sectionList.map((section) => (
                <SectionDraftCard key={section.id} section={section} />
              ))}
            </div>
          </ChainOfThoughtStep>

          <ChainOfThoughtStep
            icon={PaletteIcon}
            label="Design system"
            status={view.cotStepStatuses.design}
          >
            <ChainOfThoughtSearchResults>
              {view.designPicks.colorPresetName && (
                <ChainOfThoughtSearchResult>
                  {view.designPicks.colorPresetName}
                </ChainOfThoughtSearchResult>
              )}
              {view.designPicks.fontComboLabel && (
                <ChainOfThoughtSearchResult>
                  {view.designPicks.fontComboLabel}
                </ChainOfThoughtSearchResult>
              )}
              {view.designPicks.iconPrefix && (
                <ChainOfThoughtSearchResult>
                  Icons: {view.designPicks.iconPrefix}
                </ChainOfThoughtSearchResult>
              )}
            </ChainOfThoughtSearchResults>
          </ChainOfThoughtStep>

          <ChainOfThoughtStep
            icon={LayoutGridIcon}
            label="Spatial plan"
            status={view.cotStepStatuses.plan}
          >
            {view.blueprintReady && (
              <p className="text-muted-foreground text-xs">Blueprint ready.</p>
            )}
          </ChainOfThoughtStep>

          <ChainOfThoughtStep
            icon={HammerIcon}
            label="Compile layout"
            status={view.cotStepStatuses.compile}
          >
            {view.cotStepStatuses.compile === "active" && (
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader size={14} />
                Compiling sections…
              </div>
            )}
            {compileList.length > 0 && (
              <Task className="w-full">
                <TaskTrigger title="Section compile progress" />
                <TaskContent>
                  {compileList.map((task) => (
                    <TaskItem key={task.partId}>
                      {task.sectionId}:{" "}
                      {task.status === "running"
                        ? "Compiling…"
                        : task.status === "done"
                          ? task.usedFallback
                            ? "Done (fallback)"
                            : "Done"
                          : task.status === "failed"
                            ? `Failed — ${task.message ?? "error"}`
                            : "Auto-fixed"}
                    </TaskItem>
                  ))}
                </TaskContent>
              </Task>
            )}
            {toolList
              .filter((t) => t.name !== "emit_section_draft")
              .map((tool) => (
                <Tool
                  defaultOpen={tool.state === "input-available"}
                  key={tool.id}
                >
                  <ToolHeader
                    title={toolDisplayTitle(tool.name)}
                    type="tool-invocation"
                    state={tool.state}
                  />
                  <ToolContent>
                    {tool.input !== undefined && (
                      <ToolInput input={tool.input} />
                    )}
                    {tool.output !== undefined && (
                      <ToolOutput errorText={tool.error} output={tool.output} />
                    )}
                  </ToolContent>
                </Tool>
              ))}
          </ChainOfThoughtStep>

          <ChainOfThoughtStep
            icon={ShieldCheckIcon}
            label="Validate layout"
            status={view.cotStepStatuses.validate}
          >
            {view.validationSummary.status === "running" && (
              <p className="text-muted-foreground text-xs">Validating…</p>
            )}
            {view.validationSummary.status === "passed" && (
              <p className="text-muted-foreground text-xs">Validation passed.</p>
            )}
            {view.validationSummary.status === "failed" && (
              <p className="text-muted-foreground text-xs">
                {view.validationSummary.errorCount ?? 0} issue(s) found; auto-fix
                applied where possible.
              </p>
            )}
          </ChainOfThoughtStep>
        </ChainOfThoughtContent>
      </ChainOfThought>

      {view.summaryText && (phase === "done" || phase === "error") && (
        <MessageResponse>{view.summaryText}</MessageResponse>
      )}

      {phase === "done" && (
        <Actions>
          <Action
            tooltip="Copy summary"
            onClick={() => {
              void navigator.clipboard.writeText(view.summaryText);
              toast.success("Copied to clipboard");
            }}
          >
            <CopyIcon className="size-4" />
          </Action>
          {onRegenerate && (
            <Action tooltip="Regenerate" onClick={onRegenerate}>
              <RefreshCcwIcon className="size-4" />
            </Action>
          )}
        </Actions>
      )}
    </div>
  );
}
