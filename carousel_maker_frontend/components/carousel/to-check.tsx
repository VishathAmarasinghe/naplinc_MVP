'use client';

import { MessageSquare, TriangleAlert, Undo2, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Problem } from '@/lib/carousel/api';
import { canFix, fixInChat, fixProblems, leaveProblem, makeReadable, openProblems, showProblem, signOf, useReading } from '@/lib/carousel/reading';
import { useCarousel } from '@/lib/carousel/store';
import { useUi } from '@/lib/carousel/ui';
import { Tool } from './fields';

/** In the top bar, so that it is seen from every panel. What can be done about each one opens with a click. */
export function ToCheck() {
  const state = useReading();
  const pages = useCarousel((s) => s.view!.design.pages);
  const open = useUi((s) => s.toCheck);
  const [showLeft, setShowLeft] = useState(false);
  const list = openProblems(state);
  const left = state.problems.filter((p) => !list.includes(p));
  if (!list.length && !left.length) return null;
  if (!list.length && !open) return null;
  const hard = list.filter((p) => p.kind === 'hard' && canFix(p));
  const others = list.filter((p) => p.kind !== 'hard' && canFix(p));
  const no = (p: Problem) => pages.findIndex((x) => x.id === p.pageId) + 1;
  const setOpen = (toCheck: boolean) => { useUi.setState({ toCheck }); if (!toCheck) setShowLeft(false); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span role="status" className="flex">
        <PopoverTrigger data-problems={list.length} className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2.5 text-xs font-medium whitespace-nowrap hover:bg-amber-500/20">
          <TriangleAlert className="size-4 shrink-0 text-amber-600" />{list.length} to check
        </PopoverTrigger>
      </span>
      <PopoverContent align="end" className="w-96 p-3 text-xs">
        <p className="text-sm font-medium">{list.length === 0 ? 'Nothing is left to check' : list.length === 1 ? 'One thing to check' : `${list.length} things to check`}</p>
        <ul className="max-h-72 divide-y divide-border overflow-y-auto">
          {list.map((p) => (
            <li key={signOf(p)} data-problem={p.kind} className="flex items-start gap-2 py-2">
              <button type="button" onClick={() => showProblem(p)} title="Show it on the slide" className="min-w-0 flex-1 text-left hover:underline">
                <span className="block truncate font-medium">Slide {no(p)}: {p.name}</span>
                <span className="block text-muted-foreground">{p.message}</span>
              </button>
              {canFix(p) ? <Button size="sm" variant="secondary" disabled={state.asking} onClick={() => fixProblems([p])}><Wrench /> Fix</Button> : null}
              <Tool label="Fix in chat (the agents cost a little)" onClick={() => { setOpen(false); fixInChat(p); }}><MessageSquare /></Tool>
              <Tool label="Leave it as it is" onClick={() => leaveProblem(p)}><X /></Tool>
            </li>
          ))}
        </ul>
        {hard.length ? <Button size="sm" variant="secondary" className="w-full" disabled={state.asking} onClick={() => makeReadable(hard)}>Make {hard.length === 1 ? 'the words' : `all ${hard.length} texts`} readable</Button> : null}
        {others.length > 1 ? <Button size="sm" variant="secondary" className="w-full" disabled={state.asking} onClick={() => fixProblems(others)}>Fix the other {others.length}</Button> : null}
        {list.some((p) => p.kind === 'hard' && !canFix(p)) ? <p className="text-muted-foreground">Where no colour can be read, make the pattern, gradient or picture behind the words weaker.</p> : null}
        {left.length ? (
          showLeft
            ? <ul className="space-y-1 border-t border-border pt-2 text-muted-foreground">{left.map((p) => <li key={signOf(p)} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">Slide {no(p)}: {p.name}. {p.message}</span><Tool label="Check it again" onClick={() => leaveProblem(p, false)}><Undo2 /></Tool></li>)}</ul>
            : <button type="button" className="text-left text-muted-foreground hover:underline" onClick={() => setShowLeft(true)}>{left.length} left as {left.length === 1 ? 'it is' : 'they are'}</button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
