'use client';

import * as React from 'react';
import { InfoIcon } from 'lucide-react';
import { ApproverPicker, countRoles } from '@/components/posts/approval/ApproverPicker';
import { useWorkspaceRole } from '@/components/posts/PostsList';
import { StatusDot } from '@/components/posts/StatusDot';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionSelect } from '@/components/ui/option-select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { APIService } from '@/services/api';
import {
  approvalSettingsService,
  type ApprovalSettings,
  type ApprovalSettingsInput,
} from '@/services/approvalSettingsService';
import type { ApproverInput } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';

const DAYS_MAX = 90;

const plain = (approver: ApproverInput): ApproverInput =>
  approver.kind === 'MEMBER'
    ? { kind: 'MEMBER', userId: approver.userId }
    : approver.kind === 'ROLE'
      ? { kind: 'ROLE', role: approver.role }
      : { kind: 'EMAIL', email: approver.email };

const inputOf = ({ required, writerMayChange, defaultDeadlineDays, steps }: ApprovalSettings): ApprovalSettingsInput => ({
  required,
  writerMayChange,
  defaultDeadlineDays,
  steps: steps.map(({ statusId, approvers }) => ({ statusId, approvers: approvers.map(plain) })),
});

/** Asks before unsaved settings are lost, by closing the tab or by a link inside the app. */
function useLeaveWarning(active: boolean) {
  React.useEffect(() => {
    if (!active) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (window.confirm('Leave without saving your changes?')) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active]);
}

function SettingRow({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id}>{title}</Label>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

function Form({
  workspaceId,
  initial,
  canChange,
}: {
  workspaceId: string;
  initial: ApprovalSettings;
  canChange: boolean;
}) {
  const [settings, setSettings] = React.useState(initial);
  const [form, setForm] = React.useState(() => inputOf(initial));
  const [saving, setSaving] = React.useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(inputOf(settings));
  useLeaveWarning(changed);

  const set = (change: Partial<ApprovalSettingsInput>) => setForm((present) => ({ ...present, ...change }));
  const roles = countRoles(settings.members);
  const days = form.defaultDeadlineDays;
  const validDays = days === null || (Number.isInteger(days) && days >= 1 && days <= DAYS_MAX);
  const gone = Object.fromEntries(
    settings.steps.flatMap((step) =>
      step.approvers.flatMap((a) => (a.kind === 'MEMBER' && a.gone ? [[a.userId, a.label] as const] : [])),
    ),
  );
  const empty = settings.steps.filter((_, i) => !form.steps[i].approvers.length);
  const disabled = !canChange || saving;

  const save = async () => {
    setSaving(true);
    try {
      const next = await approvalSettingsService.save(workspaceId, form);
      setSettings(next);
      setForm(inputOf(next));
      emitToast('Approval settings saved.', 'success');
    } catch (error) {
      emitToast(APIService.getErrorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="flex max-w-2xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && validDays) void save();
      }}
    >
      {canChange ? null : (
        <Alert>
          <InfoIcon />
          <AlertDescription>Only the owner and admins can change these settings.</AlertDescription>
        </Alert>
      )}

      <SettingRow
        id="approval-required"
        title="Posts need approval"
        description="A post can only become Approved after its review. Changing an approved post needs approval again."
      >
        <Switch
          id="approval-required"
          checked={form.required}
          disabled={disabled}
          onCheckedChange={(required) => set({ required })}
        />
      </SettingRow>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Default approvers</h2>
          <p className="text-sm text-muted-foreground">
            They are filled in when someone requests approval. A role is done when one person with it approves. Reviews that
            are open now do not change.
          </p>
        </div>
        {settings.steps.map((step, i) => (
          <div key={step.statusId} className="flex flex-col gap-2.5 rounded-lg border p-3">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <StatusDot color={step.color} />
              {settings.steps.length > 1 ? `Step ${i + 1}: ` : ''}
              {step.name}
            </h3>
            <ApproverPicker
              label={step.name}
              value={form.steps[i].approvers}
              onChange={(approvers) =>
                set({ steps: form.steps.map((other, j) => (j === i ? { ...other, approvers } : other)) })
              }
              members={settings.members}
              roles={roles}
              gone={gone}
              disabled={disabled}
            />
          </div>
        ))}
        {form.required && empty.length ? (
          <p className="text-sm text-muted-foreground">
            {empty.map((step) => step.name).join(', ')}: without a default approver, writers must choose one each time.
          </p>
        ) : null}
      </section>

      <SettingRow
        id="approval-writer"
        title="Writers may change the approvers"
        description="When this is off, posts always go to the default approvers. The owner and admins can still choose others."
      >
        <Switch
          id="approval-writer"
          checked={form.writerMayChange}
          disabled={disabled}
          onCheckedChange={(writerMayChange) => set({ writerMayChange })}
        />
      </SettingRow>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="approval-days">Default deadline</Label>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <OptionSelect
            aria-label="Default deadline"
            options={[
              { value: 'none', label: 'No deadline' },
              { value: 'days', label: 'After some days' },
            ]}
            value={days === null ? 'none' : 'days'}
            onValueChange={(kind) => set({ defaultDeadlineDays: kind === 'none' ? null : (days ?? 3) })}
            disabled={disabled}
          />
          {days === null ? null : (
            <>
              <Input
                id="approval-days"
                type="number"
                min={1}
                max={DAYS_MAX}
                className="w-20"
                aria-invalid={!validDays}
                value={Number.isNaN(days) ? '' : days}
                disabled={disabled}
                onChange={(e) => set({ defaultDeadlineDays: e.target.valueAsNumber })}
              />
              days after the request
            </>
          )}
        </div>
        {validDays ? null : (
          <p role="alert" className="text-sm text-destructive">
            Enter a number from 1 to {DAYS_MAX}.
          </p>
        )}
      </div>

      {canChange ? (
        <div>
          <Button type="submit" disabled={!changed || !validDays || saving}>
            {saving ? <Spinner data-icon="inline-start" /> : null}
            Save
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function Loaded({ workspaceId, canChange }: { workspaceId: string; canChange: boolean }) {
  const [settings, setSettings] = React.useState<ApprovalSettings | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(
    () =>
      approvalSettingsService.get(workspaceId).then(
        (next) => {
          setSettings(next);
          setError(null);
        },
        (e) => setError(APIService.getErrorMessage(e)),
      ),
    [workspaceId],
  );
  React.useEffect(() => void load(), [load]);

  if (settings) return <Form workspaceId={workspaceId} initial={settings} canChange={canChange} />;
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

export function ApprovalSettingsPage() {
  const { workspaceId, isClient, isManager } = useWorkspaceRole();
  return (
    <div>
      <h1 className="text-lg font-semibold tracking-tight">Approvals</h1>
      <p className="mb-6 text-sm text-muted-foreground">Who reviews the posts of this workspace before they go out.</p>
      {!workspaceId ? null : isClient ? (
        <p className="text-sm">You cannot see this page. It is for the team of this workspace.</p>
      ) : (
        <Loaded key={workspaceId} workspaceId={workspaceId} canChange={isManager} />
      )}
    </div>
  );
}
