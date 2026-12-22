import type { LucideIcon } from 'lucide-react';
import { ArrowRightLeft, BookOpen, CheckCheck, FileText, ImageIcon, LayoutGrid, Layers, MessageSquare, Paintbrush, PenLine, Search, Send, Sparkles, Undo2 } from 'lucide-react';
import { ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader, ChainOfThoughtImage, ChainOfThoughtStep } from '@/components/ai-elements/chain-of-thought';
import { Reasoning, ReasoningContent, ReasoningTrigger } from '@/components/ai-elements/reasoning';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from '@/components/ai-elements/tool';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { laneCounts, laneStatus, laneTitle, TEAM_TOOLS, type AgentWork, type CopyChanges, type Lane, type StepItem, type WorkItem } from './agentWork.ts';

const ICONS: Record<string, LucideIcon> = {
  read_source: BookOpen, save_facts: Search, ask_user: MessageSquare, save_copy: FileText, message_designer: Send, plan_directions: Layers,
  draw_page: Paintbrush, edit_page: PenLine, go_back: Undo2, find_icon: Search, make_picture: ImageIcon, load_skill: LayoutGrid, message_content: Send, submit_design: CheckCheck,
};
const WHO = { content: 'Content agent', design: 'Designer' } as const;

/** The designer's written look at its page (plan A6) comes first: it is the reasoning people most want to read. */
const REVIEW_KEYS = ['review'];

function StepView({ step, live }: { step: StepItem; live: boolean }) {
  const state = !step.result ? 'running' : step.result.ok ? 'completed' : 'error';
  const label = step.label ?? (step.tool ? TEAM_TOOLS[step.tool] ?? step.tool : 'Answered without a tool');
  const review = REVIEW_KEYS.map((k) => step.args[k]).find(Boolean);
  const args = Object.fromEntries(Object.entries(step.args).filter(([k]) => !REVIEW_KEYS.includes(k)));
  return (
    <ChainOfThoughtStep icon={step.tool ? ICONS[step.tool] ?? Sparkles : Sparkles} status={step.result ? 'complete' : 'active'}
      label={(
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="h-4 px-1.5 text-[10px]">{WHO[step.agent]}</Badge>
          {live && !step.result ? <Shimmer as="span" duration={1.5}>{label}</Shimmer> : <span>{label}</span>}
        </span>
      )}
      description={review ? <span className="whitespace-pre-wrap"><span className="font-medium">What it sees: </span>{review}</span> : undefined}>
      {step.thinking && (
        <Reasoning defaultOpen={false}>
          <ReasoningTrigger getThinkingMessage={() => <span>What it thought</span>} />
          <ReasoningContent>{step.thinking}</ReasoningContent>
        </Reasoning>
      )}
      {step.text && <p className="text-xs whitespace-pre-wrap text-muted-foreground">{step.text}</p>}
      {step.tool && (
        <Tool>
          <ToolHeader title={step.tool} state={state} />
          <ToolContent>
            <ToolInput input={args} />
            <ToolOutput output={step.result?.ok ? step.result.text : null} errorText={step.result && !step.result.ok ? step.result.text : null} />
          </ToolContent>
        </Tool>
      )}
    </ChainOfThoughtStep>
  );
}

/** A message between the two agents, in full: this is their conversation (plan A4). */
function MessageView({ item }: { item: Extract<WorkItem, { kind: 'message' }> }) {
  const m = item.message;
  return (
    <ChainOfThoughtStep icon={ArrowRightLeft} status="complete"
      label={<span className="font-medium text-foreground">{WHO[m.from]} → {WHO[m.to]}</span>}
      description={m.replyTo ? `Message ${m.id}, answering ${m.replyTo}` : `Message ${m.id}`}>
      <blockquote data-testid="agent-message" className={cn('rounded-md border-l-2 px-3 py-2 text-xs whitespace-pre-wrap text-foreground', m.from === 'design' ? 'border-primary bg-primary/5' : 'border-amber-500 bg-amber-500/5')}>
        {m.text}
      </blockquote>
    </ChainOfThoughtStep>
  );
}

function ItemView({ item, live }: { item: WorkItem; live: boolean }) {
  switch (item.kind) {
    case 'step': return <StepView step={item} live={live} />;
    case 'message': return <MessageView item={item} />;
    case 'version':
      return (
        <ChainOfThoughtStep icon={ImageIcon} status="complete" label={`Version ${item.version}`}
          description={item.blocked ? `${item.blocked} problem${item.blocked === 1 ? '' : 's'} still block${item.blocked === 1 ? 's' : ''} it` : 'Nothing blocks it'}>
          <ChainOfThoughtImage><img src={item.thumbnail} alt={`Version ${item.version}`} className="max-h-64 w-auto rounded object-contain" loading="lazy" /></ChainOfThoughtImage>
        </ChainOfThoughtStep>
      );
    case 'mark':
      return <ChainOfThoughtStep icon={CheckCheck} status="complete" label={item.text} />;
  }
}

/** One lane, folded by default; its header says live what the agents are doing. */
function LaneView({ lane, running }: { lane: Lane; running: boolean }) {
  const live = running && !lane.done;
  const counts = laneCounts(lane);
  return (
    <ChainOfThought data-testid={`lane-${lane.key}`} className="rounded-md border bg-muted/30 px-3 py-2">
      <ChainOfThoughtHeader icon={lane.key === 'words' ? FileText : Paintbrush}>
        <span className="block truncate font-medium text-foreground">{laneTitle(lane)}</span>
        <span className="block text-xs">
          {live ? <Shimmer as="span" duration={1.5}>{laneStatus(lane)}</Shimmer> : counts || 'No steps'}
        </span>
      </ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {lane.items.map((it, i) => <ItemView key={it.kind === 'step' ? it.callId : `${it.kind}-${i}`} item={it} live={live} />)}
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}

/** What changed between the approved words and the saved post (plan phase 5: "at the end, the list of changed words"). */
export function CopyChangesCard({ changes }: { changes: CopyChanges }) {
  const empty = !changes.changes.length && !changes.newFacts.length && !changes.labels.length;
  return (
    <section aria-label="Changed words" className="flex flex-col gap-2 rounded-md border bg-card p-3 text-xs">
      <h4 className="text-sm font-medium">Words after design · draft {changes.branch.replace(/^c/, '')}</h4>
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

/** The two agents at work during one answer: a lane each for the words, the directions and every draft. */
export function AgentWorkView({ work, running }: { work: AgentWork; running: boolean }) {
  if (!work.lanes.length && !work.changes) return null;
  return (
    <div className="flex flex-col gap-2">
      {work.lanes.length > 0 && (
        <section aria-label="Agents at work" className="flex flex-col gap-2">
          {work.lanes.map((l) => <LaneView key={l.key} lane={l} running={running} />)}
        </section>
      )}
      {work.changes && <CopyChangesCard changes={work.changes} />}
    </div>
  );
}
