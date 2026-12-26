'use client';

import * as React from 'react';
import { MailIcon, PlusIcon, UserIcon, UsersIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { approverKey, people, ROLE_LABEL } from '@/lib/posts/approvalText';
import { cn } from '@/lib/utils';
import type { ApprovalMember, ApproverInput, WorkspaceRole } from '@/services/postsService';

export const APPROVERS_MAX = 10;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const ICON = { MEMBER: UserIcon, ROLE: UsersIcon, EMAIL: MailIcon };

/** How many people have each role, highest role first. */
export function countRoles(members: ApprovalMember[]): { role: WorkspaceRole; people: number }[] {
  return (Object.keys(ROLE_LABEL) as WorkspaceRole[]).map((role) => ({
    role,
    people: members.filter((member) => member.role === role).length,
  }));
}

/** Who approves a step: roles, members and outside addresses. */
export function ApproverPicker({
  label,
  value,
  onChange,
  members,
  roles,
  gone = {},
  disabled = false,
}: {
  /** Names the step for screen readers. */
  label: string;
  value: ApproverInput[];
  onChange: (value: ApproverInput[]) => void;
  members: ApprovalMember[];
  roles: { role: WorkspaceRole; people: number }[];
  /** Names of chosen members who left, by user id. */
  gone?: Record<string, string>;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const chosen = new Set(value.map(approverKey));
  const email = search.trim().toLowerCase();
  const known = members.find((member) => member.email.toLowerCase() === email);

  const add = (approver: ApproverInput) => {
    if (!chosen.has(approverKey(approver))) onChange([...value, approver]);
    setSearch('');
    setOpen(false);
  };
  const describe = (approver: ApproverInput): { name: string; detail: string | null; isGone?: boolean } => {
    if (approver.kind === 'EMAIL') return { name: approver.email, detail: 'by email' };
    if (approver.kind === 'ROLE') {
      const count = roles.find(({ role }) => role === approver.role)?.people ?? 0;
      return {
        name: `One ${ROLE_LABEL[approver.role]}`,
        detail: count ? `asks ${people(count)}` : 'nobody has this role',
        isGone: !count,
      };
    }
    const member = members.find(({ userId }) => userId === approver.userId);
    return member
      ? { name: member.name, detail: null }
      : { name: gone[approver.userId] ?? 'Former member', detail: 'left the workspace', isGone: true };
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {value.length ? (
        <ul className="contents" aria-label={`Approvers for ${label}`}>
          {value.map((approver) => {
            const Icon = ICON[approver.kind];
            const { name, detail, isGone } = describe(approver);
            return (
              <li
                key={approverKey(approver)}
                className={cn(
                  'flex h-7 max-w-full items-center gap-1.5 rounded-md border bg-card pr-1 pl-2 text-sm',
                  disabled && 'pr-2',
                  isGone && 'border-warning/40 bg-warning/5',
                )}
              >
                <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 truncate" title={name}>
                  {name}
                </span>
                {detail ? (
                  <span className={cn('shrink-0 text-xs text-muted-foreground', isGone && 'text-warning')}>{detail}</span>
                ) : null}
                {disabled ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${name}`}
                    onClick={() => onChange(value.filter((other) => other !== approver))}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : disabled ? (
        <span className="text-sm text-muted-foreground">No approvers</span>
      ) : null}
      {disabled ? null : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={value.length >= APPROVERS_MAX}
                aria-label={`Add an approver for ${label}`}
              />
            }
          >
            <PlusIcon data-icon="inline-start" />
            {value.length >= APPROVERS_MAX ? `${APPROVERS_MAX} at most` : 'Add approver'}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-0">
            <Command>
              <CommandInput placeholder="Name, role or email address" value={search} onValueChange={setSearch} />
              <CommandList>
                <CommandEmpty className="px-3 text-muted-foreground">
                  Nobody found. Type a whole email address to ask someone outside.
                </CommandEmpty>
                {EMAIL.test(email) && !known ? (
                  <CommandGroup heading="By email, without an account">
                    <CommandItem value={email} onSelect={() => add({ kind: 'EMAIL', email })} disabled={chosen.has(email)}>
                      <MailIcon /> <span className="min-w-0 truncate">{email}</span>
                    </CommandItem>
                  </CommandGroup>
                ) : null}
                <CommandGroup heading="One person with the role">
                  {roles
                    .filter(({ role, people: count }) => count && !chosen.has(role))
                    .map(({ role, people: count }) => (
                      <CommandItem
                        key={role}
                        value={`${ROLE_LABEL[role]} role`}
                        onSelect={() => add({ kind: 'ROLE', role })}
                      >
                        <UsersIcon /> {ROLE_LABEL[role]}
                        <span className="text-xs text-muted-foreground">asks {people(count)}</span>
                      </CommandItem>
                    ))}
                </CommandGroup>
                <CommandGroup heading="People">
                  {members
                    .filter(({ userId }) => !chosen.has(userId))
                    .map((member) => (
                      <CommandItem
                        key={member.userId}
                        value={`${member.name} ${member.email}`}
                        onSelect={() => add({ kind: 'MEMBER', userId: member.userId })}
                      >
                        <UserIcon />
                        <span className="min-w-0">
                          <span className="block truncate">{member.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {member.email} · {ROLE_LABEL[member.role]}
                          </span>
                        </span>
                      </CommandItem>
                    ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
