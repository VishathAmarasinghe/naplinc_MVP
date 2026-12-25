'use client';

import { CheckIcon, ChevronDownIcon, FileText, Paintbrush, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Reasoning, ReasoningContent, ReasoningTrigger, useReasoning } from '@/components/ai-elements/reasoning';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { Subagent, SubagentContent, SubagentTrigger } from '@/components/ai-elements/subagent';
import { ToolInput, ToolOutput } from '@/components/ai-elements/tool';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Message, MessageContent, MessageHeader } from '@/components/ui/message';
import { laneCounts, laneStatus, stepLabel, whoIs, type CopyChanges, type Lane, type LaneItem, type StepItem } from '@/lib/carousel/chat/turn';
import { useCarousel } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';

/**
 * The agents' work as part of the conversation, taken over from the visual builder: what they think, one short line for
 * every tool, their messages to each other, and every look or slide as one line that opens into what was done for it.
 */

/** Longer messages are folded. */
const LONG = 480;

function ThoughtLabel() {
  const { isOpen } = useReasoning();
  return <><span className="font-medium text-foreground/80">Thought</span> briefly<ChevronDownIcon className={cn('size-3.5 transition-transform', isOpen && 'rotate-180')} aria-hidden /></>;
}

export function StepView({ step, live }: { step: StepItem; live: boolean }) {
  const running = live && !step.result;
  const refused = step.result && !step.result.ok;
  const label = stepLabel(step);
  // The designer's own look at its slide is what people want to read most.
  const { review, ...args } = step.args;
  const hasDetail = !!(review || Object.keys(args).length || step.result);
  const [verb, ...rest] = (label ?? '').split(' ');
  return (
    <div className="flex min-w-0 flex-col gap-1" data-agent={step.agent}>
      {step.thinking ? (
        <Reasoning defaultOpen={false}>
          <ReasoningTrigger className="w-fit gap-1"><ThoughtLabel /></ReasoningTrigger>
          <ReasoningContent className="mt-1 border-l pl-3">{step.thinking}</ReasoningContent>
        </Reasoning>
      ) : null}
      {step.text ? <p className="text-sm whitespace-pre-wrap">{step.text}</p> : null}
      {label ? (
        <Collapsible>
          <CollapsibleTrigger data-tool={step.tool} disabled={!hasDetail} className="group/step flex w-fit max-w-full items-center gap-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground disabled:hover:text-muted-foreground">
            {running ? <Shimmer as="span" duration={1.5}>{label}</Shimmer> : <span className="truncate"><span className="font-medium text-foreground/80">{verb}</span> {rest.join(' ')}</span>}
            {refused ? <span className="shrink-0">· tried again</span> : null}
            {hasDetail ? <ChevronDownIcon className="size-3 shrink-0 opacity-0 transition group-hover/step:opacity-100 group-focus-visible/step:opacity-100 group-data-[panel-open]/step:rotate-180 group-data-[panel-open]/step:opacity-100" aria-hidden /> : null}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-1.5 flex flex-col gap-2 border-l pl-3 outline-none">
            {review ? <p className="text-xs whitespace-pre-wrap"><span className="font-medium">What it sees: </span>{review}</p> : null}
            <ToolInput input={args} />
            <ToolOutput output={step.result?.ok ? step.result.text : null} errorText={refused ? step.result!.text : null} />
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}

function AgentMessage({ message: m }: { message: Extract<LaneItem, { kind: 'message' }>['message'] }) {
  const [open, setOpen] = useState(false);
  const long = m.text.length > LONG;
  return (
    <Message>
      <MessageContent className="gap-1">
        <MessageHeader className="px-0">{whoIs(m.from)} → {whoIs(m.to)}</MessageHeader>
        <Bubble variant="muted" className={cn('max-w-full', m.from === 'design' ? 'bg-primary/5' : 'bg-amber-500/10')}>
          <BubbleContent data-agent-message className={cn('text-[13px]', long && !open && 'line-clamp-6')}>{m.text}</BubbleContent>
          {long ? <button type="button" className="mt-1 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show more'}</button> : null}
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function ItemView({ item, live }: { item: LaneItem; live: boolean }) {
  switch (item.kind) {
    case 'step': return <StepView step={item} live={live} />;
    case 'message': return <AgentMessage message={item.message} />;
    case 'version': return (
      <figure className="flex flex-col gap-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.picture} alt={`Version ${item.version}`} loading="lazy" className="max-h-56 w-fit rounded-md border object-contain" />
        <figcaption className="text-xs text-muted-foreground">Version {item.version}{item.blocked ? ` · ${item.blocked} ${item.blocked === 1 ? 'thing' : 'things'} still to fix` : ''}</figcaption>
      </figure>
    );
    case 'mark': return <p className="flex items-start gap-1.5 text-xs text-muted-foreground">{item.bad ? <TriangleAlert className="size-3.5 shrink-0 text-amber-600" aria-hidden /> : <CheckIcon className="size-3.5 shrink-0" aria-hidden />}{item.text}</p>;
  }
}

/** Slides are known to the user by their number, to the agents by their name. */
function useTitle(lane: Lane): string {
  const pages = useCarousel((s) => s.view?.design.pages);
  const id = /^Slide (.+)$/.exec(lane.title)?.[1];
  const at = id ? pages?.findIndex((p) => p.id === id) ?? -1 : -1;
  return at >= 0 ? `Slide ${at + 1}` : lane.title;
}

export function LaneView({ lane, running }: { lane: Lane; running: boolean }) {
  const live = running && !lane.done;
  const title = useTitle(lane);
  const items = lane.items.map((it, i) => <ItemView key={it.kind === 'step' ? it.callId : `${it.kind}-${i}`} item={it} live={live} />);
  // These two talk in the conversation itself.
  if (lane.key === 'words' || lane.key === 'directions') {
    const Icon = lane.key === 'words' ? FileText : Paintbrush;
    return (
      <section data-lane={lane.key} aria-label={title} className="flex min-w-0 flex-col gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Icon className="size-3.5" aria-hidden />{title}</h4>
        {items}
        {live ? <Shimmer as="span" duration={1.5} className="self-start text-xs">{laneStatus(lane)}</Shimmer> : null}
      </section>
    );
  }
  const failed = lane.items.some((i) => i.kind === 'mark' && i.bad);
  return (
    <Subagent data-lane={lane.key} defaultOpen={false}>
      <SubagentTrigger status={live ? 'running' : failed ? 'error' : 'done'} title={title} description={live ? <Shimmer as="span" duration={1.5}>{laneStatus(lane)}</Shimmer> : laneCounts(lane)} />
      <SubagentContent>{items}</SubagentContent>
    </Subagent>
  );
}

/** How the saved words differ from the approved ones. */
export function WordChanges({ changes: c }: { changes: CopyChanges }) {
  return (
    <section aria-label="Changed words" className="flex flex-col gap-1.5 text-xs">
      <h4 className="font-medium text-muted-foreground">Words that changed while drawing</h4>
      <ul className="flex flex-col gap-1.5">
        {c.changes.map((x) => <li key={x.id} className="flex flex-col gap-0.5">{x.before !== null ? <span className="text-muted-foreground line-through">{x.before}</span> : null}<span>{x.after ?? 'left out'}</span></li>)}
      </ul>
      {c.newFacts.length ? <p><span className="font-medium">New facts from your sources:</span> {c.newFacts.join(' · ')}</p> : null}
      {c.labels.length ? <p><span className="font-medium">Labels the designer added:</span> {c.labels.map((l) => `“${l}”`).join(', ')}</p> : null}
    </section>
  );
}
