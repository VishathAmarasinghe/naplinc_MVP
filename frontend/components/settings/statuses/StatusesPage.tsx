'use client';

import * as React from 'react';
import Link from 'next/link';
import { ClipboardCheckIcon, InfoIcon, PlusIcon } from 'lucide-react';
import { useWorkspaceRole } from '@/components/posts/PostsList';
import { getSettingsHref } from '@/components/settings/settingsNavConfig';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { APIService } from '@/services/api';
import type { PostStatusGroup } from '@/services/postsService';
import { STATUSES_MAX, statusesService, type WorkspaceStatus } from '@/services/statusesService';
import { DeleteStatusDialog } from './DeleteStatusDialog';
import { StatusDialog } from './StatusDialog';
import { StatusRow } from './StatusRow';

const GROUPS: { group: PostStatusGroup; title: string; text: string }[] = [
  { group: 'PREPARING', title: 'Being written', text: 'New posts, and posts that come back, start in the first one.' },
  { group: 'REVIEW', title: 'Review', text: 'Each status is a step. They follow each other in this order.' },
  { group: 'READY', title: 'Ready', text: 'Approved posts go to the first one.' },
  { group: 'PUBLISHED', title: 'Published', text: 'Only posts that are on LinkedIn.' },
];

type Open =
  | { kind: 'ADD'; group: PostStatusGroup }
  | { kind: 'EDIT' | 'DELETE'; status: WorkspaceStatus }
  | null;

function Statuses({
  workspaceId,
  initial,
  canChange,
}: {
  workspaceId: string;
  initial: WorkspaceStatus[];
  canChange: boolean;
}) {
  const [statuses, setStatuses] = React.useState(initial);
  const [open, setOpen] = React.useState<Open>(null);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  /** The review step that was just added and has no approvers yet. */
  const [newStep, setNewStep] = React.useState<string | null>(null);

  const show = (next: Open) => {
    setProblem(null);
    setOpen(next);
  };

  /** Saves one change at once. What the server refuses is said where the person is looking. */
  const run = async (send: () => Promise<WorkspaceStatus[]>): Promise<boolean> => {
    setBusy(true);
    setProblem(null);
    try {
      setStatuses(await send());
      setOpen(null);
      return true;
    } catch (error) {
      setProblem(APIService.getErrorMessage(error));
      // Someone else may have changed the statuses, or a review may have started
      await statusesService.list(workspaceId).then(setStatuses, () => {});
      return false;
    } finally {
      setBusy(false);
    }
  };

  const swap = (own: WorkspaceStatus[], i: number, j: number) => {
    const ids = own.map(({ id }) => id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(() => statusesService.order(workspaceId, own[0].group, ids));
  };

  const isFull = statuses.length >= STATUSES_MAX;
  const inReview = statuses.reduce((sum, { group, posts }) => sum + (group === 'REVIEW' ? posts : 0), 0);

  return (
    <div className="flex max-w-2xl flex-col gap-7">
      {canChange ? null : (
        <Alert>
          <InfoIcon />
          <AlertDescription>Only the owner and admins can change the statuses.</AlertDescription>
        </Alert>
      )}
      {problem && !open ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}

      {GROUPS.map(({ group, title, text }) => {
        const own = statuses.filter((status) => status.group === group);
        const isLocked = group === 'REVIEW' && inReview > 0;
        const notes = [
          canChange && isLocked
            ? `${inReview === 1 ? '1 post is' : `${inReview} posts are`} in review. Until ${inReview === 1 ? 'its review ends' : 'their reviews end'}, the steps cannot be put in another order, and a step of an open review cannot be deleted.`
            : null,
          canChange && own.length === 1 && group !== 'PUBLISHED'
            ? 'The last status of a group cannot be deleted.'
            : null,
          canChange && isFull && group !== 'PUBLISHED' ? `${STATUSES_MAX} is the most a workspace can have.` : null,
        ].filter(Boolean);
        return (
          <section key={group} aria-labelledby={`group-${group}`} className="flex flex-col gap-2.5">
            <div>
              <h2 id={`group-${group}`} className="text-sm font-semibold">
                {title}
              </h2>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
            <ul className="divide-y rounded-lg border bg-card">
              {own.map((status, i) => (
                <StatusRow
                  key={status.id}
                  status={status}
                  canChange={canChange}
                  onUp={i > 0 && !isLocked && !busy ? () => swap(own, i, i - 1) : null}
                  onDown={i < own.length - 1 && !isLocked && !busy ? () => swap(own, i, i + 1) : null}
                  onEdit={busy ? null : () => show({ kind: 'EDIT', status })}
                  onDelete={
                    own.length > 1 && !status.inOpenReview && !busy ? () => show({ kind: 'DELETE', status }) : null
                  }
                />
              ))}
            </ul>
            {notes.map((note) => (
              <p key={note} className="text-sm text-muted-foreground">
                {note}
              </p>
            ))}
            {group === 'REVIEW' && newStep ? (
              <Alert>
                <ClipboardCheckIcon />
                <AlertDescription>
                  Choose who approves in {newStep} on the{' '}
                  <Link href={getSettingsHref('workspace/approvals')}>Approvals</Link> page. It is part of every review that
                  is requested from now on.
                </AlertDescription>
              </Alert>
            ) : null}
            {canChange && group !== 'PUBLISHED' ? (
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Add status to ${title}`}
                  disabled={isFull || busy}
                  onClick={() => show({ kind: 'ADD', group })}
                >
                  <PlusIcon data-icon="inline-start" />
                  Add status
                </Button>
              </div>
            ) : null}
          </section>
        );
      })}

      {open?.kind === 'ADD' ? (
        <StatusDialog
          title="Add status"
          description={
            open.group === 'REVIEW'
              ? 'It becomes the last step of every review that is requested from now on. Open reviews keep their steps.'
              : undefined
          }
          busy={busy}
          problem={problem}
          onClose={() => show(null)}
          onSave={(input) =>
            void run(() => statusesService.add(workspaceId, { group: open.group, ...input })).then(
              (added) => added && open.group === 'REVIEW' && setNewStep(input.name),
            )
          }
        />
      ) : open?.kind === 'EDIT' ? (
        <StatusDialog
          title={`Change ${open.status.name}`}
          description={
            open.status.group === 'REVIEW' && open.status.inOpenReview
              ? 'Reviews that are open now keep the old name until they end.'
              : undefined
          }
          initial={open.status}
          busy={busy}
          problem={problem}
          onClose={() => show(null)}
          onSave={(input) => void run(() => statusesService.update(workspaceId, open.status.id, input))}
        />
      ) : open ? (
        <DeleteStatusDialog
          status={open.status}
          others={statuses.filter(({ id, group }) => group === open.status.group && id !== open.status.id)}
          busy={busy}
          problem={problem}
          onClose={() => show(null)}
          onDelete={(moveTo) =>
            void run(() => statusesService.remove(workspaceId, open.status.id, moveTo)).then(
              (deleted) => deleted && setNewStep((name) => (name === open.status.name ? null : name)),
            )
          }
        />
      ) : null}
    </div>
  );
}

function Loaded({ workspaceId, canChange }: { workspaceId: string; canChange: boolean }) {
  const [statuses, setStatuses] = React.useState<WorkspaceStatus[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(
    () =>
      statusesService.list(workspaceId).then(
        (next) => {
          setStatuses(next);
          setError(null);
        },
        (e) => setError(APIService.getErrorMessage(e)),
      ),
    [workspaceId],
  );
  React.useEffect(() => void load(), [load]);

  if (statuses) return <Statuses workspaceId={workspaceId} initial={statuses} canChange={canChange} />;
  if (!error) {
    return (
      <div className="flex justify-center py-8">
        <Spinner className="size-6" />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-3 text-sm">
      {error}
      <Button variant="outline" onClick={() => void load()}>
        Try again
      </Button>
    </div>
  );
}

export function StatusesPage() {
  const { workspaceId, isClient, isManager } = useWorkspaceRole();
  return (
    <div>
      <h1 className="text-lg font-semibold tracking-tight">Board & Statuses</h1>
      <p className="mb-6 text-sm text-muted-foreground">The columns of the board, and the steps of a review.</p>
      {!workspaceId ? null : isClient ? (
        <p className="text-sm">You cannot see this page. It is for the team of this workspace.</p>
      ) : (
        <Loaded key={workspaceId} workspaceId={workspaceId} canChange={isManager} />
      )}
    </div>
  );
}
