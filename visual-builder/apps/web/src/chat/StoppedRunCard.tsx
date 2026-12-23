import { Play, TriangleAlert } from 'lucide-react';
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationDescription, ConfirmationRequest, ConfirmationTitle } from '@/components/ai-elements/confirmation';
import type { RunRecord } from '../api.ts';

/**
 * A two-agent run a server stop broke off (plan phase 5): every step is saved, so it can continue where it stopped. Only
 * the user starts it, because it spends money; "Discard" cancels it.
 */
export function StoppedRunCard({ run, busy, onContinue, onDiscard }: { run: RunRecord; busy: boolean; onContinue: () => void; onDiscard: () => void }) {
  const when = run.updatedAt ? new Date(run.updatedAt).toLocaleString() : null;
  return (
    <Confirmation aria-label="Stopped run">
      <ConfirmationTitle icon={<TriangleAlert />}>The last design run was stopped</ConfirmationTitle>
      <ConfirmationDescription>
        The server stopped{when ? ` (${when})` : ''} while the agents were working. Their finished steps are saved: Continue goes on from
        the last one and pays only for what is left.
      </ConfirmationDescription>
      <ConfirmationRequest>
        <ConfirmationActions>
          <ConfirmationAction disabled={busy} onClick={onContinue}><Play aria-hidden /> Continue</ConfirmationAction>
          <ConfirmationAction variant="ghost" disabled={busy} onClick={onDiscard}>Discard</ConfirmationAction>
        </ConfirmationActions>
      </ConfirmationRequest>
    </Confirmation>
  );
}
