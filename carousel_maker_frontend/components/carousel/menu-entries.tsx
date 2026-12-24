'use client';

import {
  DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { entriesNow, type Entry } from '@/lib/carousel/menu';
import { useCarousel } from '@/lib/carousel/store';
import { selectionKey, useUi } from '@/lib/carousel/ui';

export function openEntries(): Entry[] {
  return entriesNow({
    showLayers: () => useUi.setState({ left: true, tab: { tab: 'part', for: selectionKey(useCarousel.getState().chosen) } }),
    showGround: () => { useCarousel.setState({ ground: true }); useUi.setState({ groundOpen: true }); },
    margins: useUi.getState().margins,
    setMargins: (margins) => useUi.setState({ margins }),
  });
}

const Entries = ({ entries }: { entries: Entry[] }) => entries.map((e, i) => {
  if (e.kind === 'line') return <DropdownMenuSeparator key={i} />;
  if (e.kind === 'sub') {
    return (
      <DropdownMenuSub key={e.label} disabled={e.off}>
        <DropdownMenuSubTrigger>{e.label}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="min-w-44"><Entries entries={e.entries} /></DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }
  if (e.ticked !== undefined) return <DropdownMenuCheckboxItem key={e.label} checked={e.ticked} onCheckedChange={e.run} closeOnClick>{e.label}</DropdownMenuCheckboxItem>;
  return (
    <DropdownMenuItem key={e.label} disabled={e.off} variant={e.danger ? 'destructive' : 'default'} onClick={e.run}>
      {e.label}{e.keys ? <DropdownMenuShortcut className="pl-6 tracking-normal">{e.keys}</DropdownMenuShortcut> : null}
    </DropdownMenuItem>
  );
});

export function MenuEntries({ entries, align = 'start' }: { entries: Entry[]; align?: 'start' | 'end' }) {
  // The slide keeps the keyboard afterwards, so that shortcuts go on working.
  return <DropdownMenuContent className="w-auto min-w-56" align={align} finalFocus={false}><Entries entries={entries} /></DropdownMenuContent>;
}
