"use client";

import { CheckIcon, GlobeIcon, MicIcon } from "lucide-react";
import { nanoid } from "nanoid";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Attachment,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
} from "@/components/ai/attachments";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai/conversation";
import {
  Message,
  MessageContent,
} from "@/components/ai/message";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorLogoGroup,
  ModelSelectorName,
  ModelSelectorTrigger,
} from "@/components/ai/model-selector";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
} from "@/components/ai/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai/suggestion";
import { DesignCreationMessage } from "@/components/infographics/generation/DesignCreationMessage";
import { StrategyInterviewMessage } from "@/components/infographics/generation/StrategyInterviewMessage";
import { briefFromChat } from "@/lib/agentsV2/briefFromChat";
import type { CanvasPreset } from "@/types/layoutDocument";
import { useGenerationSessionStore } from "@/stores/generationSessionStore";
import { useStrategySessionStore } from "@/stores/strategySessionStore";

type ChatMessage =
  | { key: string; from: "user"; content: string }
  | {
      key: string;
      from: "assistant";
      runId: string;
      turnId?: string;
      isWelcome?: boolean;
      isDesign?: boolean;
    };

const models = [
  {
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    chef: "OpenAI",
    chefSlug: "openai",
    providers: ["openai"],
  },
];

const suggestions = [
  "Create a LinkedIn infographic about AI productivity with 3 KPI stats",
  "Design a comparison infographic: remote work vs office work",
  "Build an educational layout explaining how solar panels work",
  "Make a stats-heavy infographic on global renewable energy growth",
];

function PlainMessageText({ children }: { children: ReactNode }) {
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      {children}
    </p>
  );
}

const PromptInputAttachmentsDisplay = () => {
  const attachments = usePromptInputAttachments();
  if (attachments.files.length === 0) return null;

  return (
    <Attachments variant="inline">
      {attachments.files.map((attachment) => (
        <Attachment
          data={attachment}
          key={attachment.id}
          onRemove={() => attachments.remove(attachment.id)}
        >
          <AttachmentPreview />
          <AttachmentRemove />
        </Attachment>
      ))}
    </Attachments>
  );
};

export function ChatbotDemo(props?: {
  topic?: string;
  goal?: string;
  canvasPreset?: CanvasPreset;
}) {
  const [model, setModel] = useState(models[0].id);
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [text, setText] = useState("");
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [useMicrophone, setUseMicrophone] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      key: nanoid(),
      from: "assistant",
      runId: "welcome",
      isWelcome: true,
    },
  ]);
  const [lastUserText, setLastUserText] = useState("");

  const phase = useGenerationSessionStore((s) => s.phase);
  const initRunTracking = useGenerationSessionStore((s) => s.initRunTracking);
  const ingestStreamEvent = useGenerationSessionStore((s) => s.ingestStreamEvent);
  const cancelRun = useGenerationSessionStore((s) => s.cancelRun);
  const strategyPhase = useStrategySessionStore((s) => s.phase);
  const streamingTurnId = useStrategySessionStore((s) => s.streamingTurnId);
  const sendInterviewMessage = useStrategySessionStore((s) => s.sendInterviewMessage);
  const cancelStrategy = useStrategySessionStore((s) => s.cancelSession);
  const startApproveAndDesign = useStrategySessionStore(
    (s) => s.startApproveAndDesign
  );
  const requestStructureReconfigure = useStrategySessionStore(
    (s) => s.requestStructureReconfigure
  );
  const clearReconfigureRequested = useStrategySessionStore(
    (s) => s.clearReconfigureRequested
  );
  const reconfigureRequested = useStrategySessionStore((s) => s.reconfigureRequested);
  const pendingWireframeTurnId = useStrategySessionStore((s) => s.pendingWireframeTurnId);

  const canvasPreset = props?.canvasPreset ?? "linkedin_1_1";
  const contextTopic = props?.topic?.trim();
  const contextGoal = props?.goal?.trim();
  const selectedModelData = models.find((m) => m.id === model);

  const isStreaming =
    strategyPhase === "interview" ||
    strategyPhase === "design" ||
    (phase !== "idle" && phase !== "done" && phase !== "error");

  const submitStatus: "submitted" | "streaming" | "ready" | "error" =
    phase === "error"
      ? "error"
      : isStreaming
        ? "streaming"
        : phase === "done"
          ? "ready"
          : "ready";

  useEffect(() => {
    return () => {
      cancelRun();
      cancelStrategy();
    };
  }, [cancelRun, cancelStrategy]);

  const runPipeline = useCallback(
    (rawText: string) => {
      const prefix =
        contextTopic && contextGoal
          ? `[Plan: ${contextTopic} | Goal: ${contextGoal}] `
          : contextTopic
            ? `[Plan: ${contextTopic}] `
            : "";
      const fullText = prefix + rawText;
      const brief = briefFromChat(fullText, canvasPreset);
      if (!brief) return;

      setLastUserText(fullText);
      const runId = nanoid();
      initRunTracking(brief, runId);
      const turnId = sendInterviewMessage(brief, fullText, {
        onPipelineEvent: (event) => ingestStreamEvent(runId, event),
        onTurnComplete: () => {
          if (useGenerationSessionStore.getState().phase !== "error") {
            const locked = useStrategySessionStore.getState().blueprintLocked;
            if (!locked) {
              useGenerationSessionStore.setState({ phase: "idle" });
            }
          }
        },
      });

      setMessages((prev) => [
        ...prev,
        { key: nanoid(), from: "user", content: fullText },
        { key: nanoid(), from: "assistant", runId, turnId },
      ]);
    },
    [
      canvasPreset,
      contextGoal,
      contextTopic,
      initRunTracking,
      ingestStreamEvent,
      sendInterviewMessage,
    ]
  );

  const handleSubmit = (message: PromptInputMessage) => {
    const hasText = Boolean(message.text?.trim());
    const hasAttachments = Boolean(message.files?.length);
    if (!(hasText || hasAttachments) || isStreaming) return;

    if (message.files?.length) {
      toast.success("Files attached", {
        description: `${message.files.length} file(s) attached (not sent to agent in v1)`,
      });
    }

    if (hasText) {
      clearReconfigureRequested();
      runPipeline(message.text!.trim());
    }
    setText("");
  };

  const handleSuggestionClick = (suggestion: string) => {
    if (isStreaming) return;
    runPipeline(suggestion);
  };

  const handleRegenerate = () => {
    if (!lastUserText || isStreaming) return;
    runPipeline(lastUserText.replace(/^(\[Plan:[^\]]+\]\s*)+/i, "").trim() || lastUserText);
  };

  const hasUserMessages = messages.some((message) => message.from === "user");
  const awaitingStructureDecision = Boolean(pendingWireframeTurnId);

  const handleApproveStructure = useCallback(
    (structureTurnId: string, runId: string) => {
      useGenerationSessionStore.setState({
        phase: "compose",
        scaffoldReady: false,
      });

      const designTurnId = startApproveAndDesign(structureTurnId, {
        onPipelineEvent: (event) => ingestStreamEvent(runId, event),
        onComplete: () => {
          if (useGenerationSessionStore.getState().phase !== "error") {
            useGenerationSessionStore.setState({ phase: "done", scaffoldReady: true });
          }
        },
      });

      if (!designTurnId) {
        toast.error("No active session", {
          description: "Start a conversation before approving the structure.",
        });
        return;
      }
    },
    [ingestStreamEvent, startApproveAndDesign]
  );

  const handleReconfigureStructure = useCallback(
    (turnId: string) => {
      requestStructureReconfigure(turnId);
    },
    [requestStructureReconfigure]
  );

  return (
    <div className="naplinc-chatbot-surface flex h-full min-h-0 flex-col overflow-hidden">
      <Conversation className="min-h-0 flex-1 border-b border-border">
        <ConversationContent>
          {messages.map((message) => (
            <Message from={message.from} key={message.key}>
              <MessageContent>
                {message.from === "user" ? (
                  <PlainMessageText>{message.content}</PlainMessageText>
                ) : message.isWelcome ? (
                  <PlainMessageText>
                    Describe your infographic. I will ask a few focused questions, agree on
                    structure with you, then generate on the canvas when you approve.
                  </PlainMessageText>
                ) : message.isDesign && message.turnId ? (
                  <DesignCreationMessage
                    turnId={message.turnId}
                    isStreaming={
                      strategyPhase === "design" &&
                      isStreaming &&
                      message.turnId === streamingTurnId
                    }
                  />
                ) : message.turnId ? (
                  <StrategyInterviewMessage
                    turnId={message.turnId}
                    runId={message.runId}
                    isStreaming={
                      strategyPhase === "interview" &&
                      isStreaming &&
                      message.turnId === streamingTurnId
                    }
                    onRegenerate={handleRegenerate}
                    onApproveStructure={() =>
                      handleApproveStructure(message.turnId!, message.runId)
                    }
                    onReconfigureStructure={() =>
                      handleReconfigureStructure(message.turnId!)
                    }
                  />
                ) : (
                  <StrategyInterviewMessage
                    turnId={message.runId}
                    runId={message.runId}
                    isStreaming={
                      strategyPhase === "interview" &&
                      isStreaming &&
                      message.runId === streamingTurnId
                    }
                    onRegenerate={handleRegenerate}
                    onApproveStructure={() =>
                      handleApproveStructure(message.runId, message.runId)
                    }
                    onReconfigureStructure={() =>
                      handleReconfigureStructure(message.runId)
                    }
                  />
                )}
              </MessageContent>
            </Message>
          ))}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="shrink-0 space-y-4 pt-4">
        {!hasUserMessages ? (
          <Suggestions className="px-4">
            {suggestions.map((suggestion) => (
              <Suggestion
                key={suggestion}
                onClick={() => handleSuggestionClick(suggestion)}
                suggestion={suggestion}
              />
            ))}
          </Suggestions>
        ) : null}
        <div className="w-full px-4 pb-4">
          <PromptInput globalDrop multiple onSubmit={handleSubmit}>
            <PromptInputHeader>
              <PromptInputAttachmentsDisplay />
            </PromptInputHeader>
            <PromptInputBody>
              <PromptInputTextarea
                className="min-h-28 max-h-96 resize-y"
                placeholder={
                  reconfigureRequested || awaitingStructureDecision
                    ? "Describe what to change in the structure — sections, layout, emphasis…"
                    : "Describe your infographic in detail — topic, audience, sections, stats, tone…"
                }
                onChange={(event) => setText(event.target.value)}
                value={text}
              />
            </PromptInputBody>
            <PromptInputFooter>
              <PromptInputTools>
                <PromptInputActionMenu>
                  <PromptInputActionMenuTrigger />
                  <PromptInputActionMenuContent>
                    <PromptInputActionAddAttachments />
                  </PromptInputActionMenuContent>
                </PromptInputActionMenu>
                <PromptInputButton
                  onClick={() => setUseMicrophone(!useMicrophone)}
                  variant={useMicrophone ? "default" : "ghost"}
                >
                  <MicIcon size={16} />
                  <span className="sr-only">Microphone</span>
                </PromptInputButton>
                <PromptInputButton
                  onClick={() => setUseWebSearch(!useWebSearch)}
                  variant={useWebSearch ? "default" : "ghost"}
                >
                  <GlobeIcon size={16} />
                  <span>Search</span>
                </PromptInputButton>
                <ModelSelector onOpenChange={setModelSelectorOpen} open={modelSelectorOpen}>
                  <ModelSelectorTrigger asChild>
                    <PromptInputButton>
                      {selectedModelData?.chefSlug && (
                        <ModelSelectorLogo provider={selectedModelData.chefSlug} />
                      )}
                      {selectedModelData?.name && (
                        <ModelSelectorName>{selectedModelData.name}</ModelSelectorName>
                      )}
                    </PromptInputButton>
                  </ModelSelectorTrigger>
                  <ModelSelectorContent>
                    <ModelSelectorInput placeholder="Search models..." />
                    <ModelSelectorList>
                      <ModelSelectorEmpty>No models found.</ModelSelectorEmpty>
                      {["OpenAI"].map((chef) => (
                        <ModelSelectorGroup heading={chef} key={chef}>
                          {models
                            .filter((m) => m.chef === chef)
                            .map((m) => (
                              <ModelSelectorItem
                                key={m.id}
                                onSelect={() => {
                                  setModel(m.id);
                                  setModelSelectorOpen(false);
                                }}
                                value={m.id}
                              >
                                <ModelSelectorLogo provider={m.chefSlug} />
                                <ModelSelectorName>{m.name}</ModelSelectorName>
                                <ModelSelectorLogoGroup>
                                  {m.providers.map((provider) => (
                                    <ModelSelectorLogo key={provider} provider={provider} />
                                  ))}
                                </ModelSelectorLogoGroup>
                                {model === m.id ? (
                                  <CheckIcon className="ml-auto size-4" />
                                ) : (
                                  <div className="ml-auto size-4" />
                                )}
                              </ModelSelectorItem>
                            ))}
                        </ModelSelectorGroup>
                      ))}
                    </ModelSelectorList>
                  </ModelSelectorContent>
                </ModelSelector>
              </PromptInputTools>
              <PromptInputSubmit
                disabled={!text.trim() || isStreaming}
                status={submitStatus}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}

export default ChatbotDemo;
