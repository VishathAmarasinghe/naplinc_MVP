'use client';

import type { AssignableMemberRole, WorkspaceOption } from './members.types';
import { SendIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';

export interface InviteMembersSectionProps {
  /** Workspaces where the person may invite. */
  workspaces: WorkspaceOption[];
  /** Roles the person may give in the chosen workspace. */
  roles: AssignableMemberRole[];
  email: string;
  role: AssignableMemberRole;
  workspaceId: string;
  onEmailChange: (value: string) => void;
  onRoleChange: (role: AssignableMemberRole) => void;
  onWorkspaceChange: (workspaceId: string) => void;
  onSendInvite: () => void;
  /** When true, disables inputs and the send button while the invite request is in flight. */
  isSubmitting?: boolean;
}

export function InviteMembersSection({
  workspaces,
  roles,
  email,
  role,
  workspaceId,
  onEmailChange,
  onRoleChange,
  onWorkspaceChange,
  onSendInvite,
  isSubmitting = false,
}: InviteMembersSectionProps) {
  return (
    <section className="mb-6 rounded-xl border p-4">
      <h2 className="text-base font-semibold">Invite workspace members</h2>
      <p className="mb-5 text-sm text-muted-foreground">
        Send an email invitation with a role. Invited people have 14 days to accept the invitation.
      </p>
      <div className="grid gap-4 @md/section:grid-cols-2 @2xl/section:flex @2xl/section:items-end">
        <Field data-disabled={isSubmitting} className="@md/section:col-span-2 @2xl/section:flex-2">
          <FieldLabel htmlFor="email-address">Email address</FieldLabel>
          <Input
            id="email-address"
            type="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            disabled={isSubmitting}
          />
        </Field>
        <Field data-disabled={isSubmitting} className="@2xl/section:flex-1">
          <FieldLabel htmlFor="invite-role">Role</FieldLabel>
          <Select
            value={role}
            onValueChange={(value) => value && onRoleChange(value as AssignableMemberRole)}
            disabled={isSubmitting}
          >
            <SelectTrigger id="invite-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {roles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field data-disabled={isSubmitting} className="@2xl/section:flex-1">
          <FieldLabel htmlFor="invite-workspace">Workspace</FieldLabel>
          <Select
            items={workspaces.map((ws) => ({ value: ws.id, label: ws.name }))}
            value={workspaceId}
            onValueChange={(value) => value && onWorkspaceChange(value)}
            disabled={isSubmitting}
          >
            <SelectTrigger id="invite-workspace" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {workspaces.map((ws) => (
                  <SelectItem key={ws.id} value={ws.id}>
                    {ws.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Button
          className="@md/section:col-span-2"
          onClick={onSendInvite}
          disabled={isSubmitting || workspaces.length === 0}
        >
          {isSubmitting ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <SendIcon data-icon="inline-start" />
          )}
          Send invite
        </Button>
      </div>
    </section>
  );
}
