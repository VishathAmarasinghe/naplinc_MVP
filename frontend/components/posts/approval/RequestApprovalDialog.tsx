'use client';

import * as React from 'react';
import { TriangleAlertIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import type { ApprovalProposal, ApprovalRequest, ApproverInput } from '@/services/postsService';
import { ApproverPicker } from './ApproverPicker';

const NOTE_MAX = 1000;

/** The value of a date and time field, in the reader's time zone. */
function toLocalInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Who is asked in each step, with a note and a deadline. Mounted anew for each request. */
export function RequestApprovalDialog({
  proposal,
  hint,
  busy,
  onClose,
  onSend,
}: {
  proposal: ApprovalProposal;
  /** One more sentence above the form. */
  hint?: string;
  busy: boolean;
  onClose: () => void;
  onSend: (request: Omit<ApprovalRequest, 'revision'>) => void;
}) {
  const [approvers, setApprovers] = React.useState<Record<string, ApproverInput[]>>(() =>
    Object.fromEntries(proposal.steps.map((step) => [step.statusId, step.approvers])),
  );
  const [note, setNote] = React.useState('');
  const [dueAt, setDueAt] = React.useState(() => (proposal.dueAt ? toLocalInput(new Date(proposal.dueAt)) : ''));
  const [now] = React.useState(() => new Date());
  const [problem, setProblem] = React.useState<string | null>(null);

  const several = proposal.steps.length > 1;
  const send = () => {
    const empty = proposal.steps.find((step) => !approvers[step.statusId].length);
    const past = dueAt && new Date(dueAt).getTime() <= Date.now();
    const next = empty
      ? `Choose an approver for ${empty.name}.`
      : past
        ? 'The deadline must be in the future.'
        : null;
    setProblem(next);
    if (next) return;
    onSend({
      steps: proposal.steps.map(({ statusId }) => ({ statusId, approvers: approvers[statusId] })),
      note: note.trim() || null,
      dueAt: dueAt ? new Date(dueAt).toISOString() : null,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request approval</DialogTitle>
          <DialogDescription>
            The post cannot be changed while it is in review.
            {several ? ' The steps follow each other: the next one starts when the one before is approved.' : ''}
            {hint ? ` ${hint}` : ''}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <ol className="flex flex-col gap-4">
            {proposal.steps.map((step, i) => (
              <li key={step.statusId} className="flex flex-col gap-2">
                <p className="text-sm font-medium">{several ? `${i + 1}. ${step.name}` : 'Who must approve'}</p>
                {step.missing.map((text) => (
                  <p key={text} className="flex items-start gap-1.5 text-sm text-warning">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> {text}
                  </p>
                ))}
                <ApproverPicker
                  label={step.name}
                  value={approvers[step.statusId]}
                  onChange={(next) => {
                    setProblem(null);
                    setApprovers((present) => ({ ...present, [step.statusId]: next }));
                  }}
                  members={proposal.members}
                  roles={proposal.roles}
                  disabled={!step.mayChange || busy}
                />
              </li>
            ))}
          </ol>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="approval-note">Note (optional)</Label>
            <Textarea
              id="approval-note"
              value={note}
              maxLength={NOTE_MAX}
              disabled={busy}
              placeholder="What should they look at?"
              className="min-h-16"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="approval-deadline">Deadline (optional)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="approval-deadline"
                type="datetime-local"
                className="w-56"
                value={dueAt}
                min={toLocalInput(now)}
                disabled={busy}
                onChange={(e) => {
                  setProblem(null);
                  setDueAt(e.target.value);
                }}
              />
              {dueAt ? (
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setDueAt('')}>
                  No deadline
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Reviewers are reminded one day before and at the deadline. Nothing is approved on its own.
            </p>
          </div>

          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner data-icon="inline-start" /> : null}
              Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
