'use client';

import { useUi } from '@/lib/carousel/ui';
import { Choice } from './fields';

const SCOPES = [{ value: 'all', name: 'All slides' }, { value: 'one', name: 'Only this slide' }] as const;

/** What a click on a look changes. */
export function ScopeChoice() {
  const scope = useUi((s) => s.scope);
  return <Choice label="What changes" value={scope} options={SCOPES} onValue={(v) => useUi.setState({ scope: v })} />;
}
