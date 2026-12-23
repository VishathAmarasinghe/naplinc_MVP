import { useState } from 'react';
import { CheckIcon, ChevronDownIcon, FileText, Paintbrush } from 'lucide-react';
import { Reasoning, ReasoningContent, ReasoningTrigger, useReasoning } from '@/components/ai-elements/reasoning';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Subagent, SubagentContent, SubagentTask, SubagentTrigger } from '@/components/ai-elements/subagent';
import { ToolInput, ToolOutput } from '@/components/ai-elements/tool';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Message, MessageContent, MessageHeader } from '@/components/ui/message';
import { cn } from '@/lib/utils';
import { laneCounts, laneStatus, laneTitle, TEAM_TOOLS, type CopyChanges, type Lane, type StepItem, type WorkItem } from './agentWork.ts';

/**
 * The two agents' work as part of the conversation (the way loopwix's build chat and Cursor show an agent at work): what
 * the content agent and the designer think, short "Verb what" lines for their tools, the messages they send each other
 * as chat messages, and each draft as a subagent run that opens into its own trace. Nothing is a card: details open on a
 * click, in place.
 */

const WHO = { content: 'Content agent', design: 'Designer' } as const;
/** The designer's written look at its page (plan A6): the reasoning people most want to read. */
const REVIEW_KEYS = ['review'];
/** Messages longer than this are shown folded, with "Show more". */
const LONG_MESSAGE_CHARS = 480;

/** "Thought briefly ⌄", or "Thinking" while it streams: Cursor's label, without the brain icon. */
function ThoughtLabel() {
  const { isStreaming, isOpen } = useReasoning();
  return (
    <>
      <span className="font-medium text-foreground/80">{isStreaming ? 'Thinking' : 'Thought'}</span>
      {!isStreaming && <span>{' '}briefly</span>}
      <ChevronDownIcon className={cn('size-3.5 transition-transform', isOpen ? 'rotate-180' : 'rotate-0')} aria-hidden />
    </>
  );
}

/** "Drawing the page" → **Drawing** the page. */
function VerbLine({ text }: { text: string }) {
  const [verb, ...rest] = text.split(' ');
  return <><span className="font-medium text-foreground/80">{verb}</span>{rest.length ? ` ${rest.join(' ')}` : ''}</>;
}

/** One step: the agent's thought, folded, then its tool as one short line that opens into what went in and came out. */
function StepView({ step, live }: { step: StepItem; live: boolean }) {
  const running = live && !step.result;
  const refused = step.result && !step.result.ok;
  const label = step.label ?? (step.tool ? TEAM_TOOLS[step.tool] ?? step.tool : null);
  const review = REVIEW_KEYS.map((k) => step.args[k]).find(Boolean);
  const args = Object.fromEntries(Object.entries(step.args).filter(([k]) => !REVIEW_KEYS.includes(k)));
  const hasDetail = Boolean(review || Object.keys(args).length || step.result);
  return (
    <div className="flex flex-col gap-1" data-agent={step.agent}>
      {step.thinking && (
        <Reasoning defaultOpen={false}>
          <ReasoningTrigger className="w-fit gap-1"><ThoughtLabel /></ReasoningTrigger>
          <ReasoningContent className="mt-1 border-l pl-3">{step.thinking}</ReasoningContent>
        </Reasoning>
      )}
      {step.text && <p className="text-sm whitespace-pre-wrap">{step.text}</p>}
      {label && (
        <Collapsible>
          <CollapsibleTrigger disabled={!hasDetail}
            className="group/step flex w-fit max-w-full items-center gap-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground disabled:hover:text-muted-foreground">
            {running ? <Shimmer as="span" duration={1.5}>{label}</Shimmer> : <span className={cn('truncate', refused && 'text-destructive')}><VerbLine text={label} /></span>}
            {refused && <span className="text-destructive">· refused</span>}
            {step.tool && <span className="sr-only">({step.tool})</span>}
            {hasDetail && <ChevronDownIcon className="size-3 shrink-0 opacity-0 transition group-hover/step:opacity-100 group-data-[panel-open]/step:rotate-180 group-data-[panel-open]/step:opacity-100" aria-hidden />}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-1.5 flex flex-col gap-2 border-l pl-3 outline-none data-[open]:animate-in data-[open]:fade-in-0">
            {review && <p className="text-xs whitespace-pre-wrap"><span className="font-medium">What it sees: </span>{review}</p>}
            <ToolInput input={args} />
            <ToolOutput output={step.result?.ok ? step.result.text : null} errorText={refused ? step.result!.text : null} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}

/** A message between the two agents, in full (plan A4), as a chat message of the one who wrote it. */
function AgentMessage({ item }: { item: Extract<WorkItem, { kind: 'message' }> }) {
  const m = item.message;
  const [open, setOpen] = useState(false);
  const long = m.text.length > LONG_MESSAGE_CHARS;
  return (
    <Message align="start">
      <MessageContent className="gap-1">
        <MessageHeader className="gap-1 px-0">{WHO[m.from]} → {WHO[m.to]}{m.replyTo ? <span className="font-normal">· answering {m.replyTo}</span> : null}</MessageHeader>
        <Bubble variant="muted" className={cn('max-w-full', m.from === 'design' ? 'bg-primary/5' : 'bg-amber-500/10')}>
          <BubbleContent data-testid="agent-message" className={cn('text-[13px]', long && !open && 'line-clamp-6')}>{m.text}</BubbleContent>
          {long && (
            <button type="button" className="mt-1 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setOpen(!open)}>
              {open ? 'Show less' : 'Show more'}
            </button>
          )}
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function ItemView({ item, live }: { item: WorkItem; live: boolean }) {
  switch (item.kind) {
    case 'step': return <StepView step={item} live={live} />;
    case 'message': return <AgentMessage item={item} />;
    case 'version':
      return (
        <figure className="flex flex-col gap-1">
          <img src={item.thumbnail} alt={`Version ${item.version}`} className="max-h-56 w-fit rounded-md border object-contain" loading="lazy" />
          <figcaption className="text-xs text-muted-foreground">
            Version {item.version} · {item.blocked ? `${item.blocked} problem${item.blocked === 1 ? '' : 's'} still block${item.blocked === 1 ? 's' : ''} it` : 'nothing blocks it'}
          </figcaption>
        </figure>
      );
    case 'mark':
      return <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckIcon className="size-3.5" aria-hidden /> {item.text}</p>;
  }
}

const itemKey = (it: WorkItem, i: number) => (it.kind === 'step' ? it.callId : `${it.kind}-${i}`);

/**
 * The content agent writing the words, or the designer planning the directions: they talk in the chat itself, so their
 * steps flow in the conversation under who is working.
 */
function AgentLane({ lane, running }: { lane: Lane; running: boolean }) {
  const live = running && !lane.done;
  const Icon = lane.key === 'words' ? FileText : Paintbrush;
  return (
    <section data-testid={`lane-${lane.key}`} aria-label={laneTitle(lane)} className="flex flex-col gap-2">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" aria-hidden /> {laneTitle(lane)}
        {!live && laneCounts(lane) && <span className="font-normal">· {laneCounts(lane)}</span>}
      </h4>
      {lane.items.map((it, i) => <ItemView key={itemKey(it, i)} item={it} live={live} />)}
      {live && <Shimmer as="span" duration={1.5} className="text-xs">{laneStatus(lane)}</Shimmer>}
    </section>
  );
}

/** A draft or its polish: the designer working on one direction, as one subagent line that opens into its trace. */
function DraftLane({ lane, running }: { lane: Lane; running: boolean }) {
  const live = running && !lane.done;
  const steps = lane.items.filter((it): it is StepItem => it.kind === 'step');
  const failed = !live && lane.done && !lane.items.some((it) => it.kind === 'version') && steps.length > 0;
  return (
    <Subagent data-testid={`lane-${lane.key}`} defaultOpen={false}>
      <SubagentTrigger status={live ? 'running' : failed ? 'error' : 'done'} title={laneTitle(lane)}
        description={live ? <Shimmer as="span" duration={1.5}>{laneStatus(lane)}</Shimmer> : laneCounts(lane) || 'No steps'} />
      <SubagentContent>
        {lane.idea && <SubagentTask>{lane.polish ? 'Polish' : 'Draw'} the direction: {lane.idea}</SubagentTask>}
        {lane.items.map((it, i) => <ItemView key={itemKey(it, i)} item={it} live={live} />)}
      </SubagentContent>
    </Subagent>
  );
}

/** One lane in its place in the conversation. */
export function LaneView({ lane, running }: { lane: Lane; running: boolean }) {
  return lane.key === 'words' || lane.key === 'directions' ? <AgentLane lane={lane} running={running} /> : <DraftLane lane={lane} running={running} />;
}

/** What changed between the approved words and the saved post (plan phase 5: "at the end, the list of changed words"). */
export function CopyChangesView({ changes }: { changes: CopyChanges }) {
  const empty = !changes.changes.length && !changes.newFacts.length && !changes.labels.length;
  return (
    <section aria-label="Changed words" className="flex flex-col gap-1.5 text-xs">
      <h4 className="text-xs font-medium text-muted-foreground">Words after design · draft {changes.branch.replace(/^c/, '')}</h4>
      {empty && <p className="text-muted-foreground">The post uses the words you approved, unchanged.</p>}
      {changes.changes.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {changes.changes.map((c) => (
            <li key={c.id} className="flex flex-col gap-0.5">
              {c.before !== null && <span className="text-muted-foreground line-through">{c.before}</span>}
              {c.after !== null ? <span>{c.after}{c.byUser ? ' (your words)' : ''}</span> : <span className="text-muted-foreground">removed</span>}
            </li>
          ))}
        </ul>
      )}
      {changes.newFacts.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="font-medium">New facts from your sources</p>
          <ul className="list-disc pl-4">{changes.newFacts.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
      {changes.labels.length > 0 && <p><span className="font-medium">Labels the designer added:</span> {changes.labels.map((l) => `“${l}”`).join(', ')}</p>}
    </section>
  );
}
