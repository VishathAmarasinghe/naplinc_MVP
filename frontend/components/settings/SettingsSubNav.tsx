'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  getSettingsHref,
  SETTINGS_NAV_SECTIONS,
  type SettingsNavItemConfig,
} from './settingsNavConfig';
import {
  BellIcon,
  BrainIcon,
  BriefcaseIcon,
  Building2Icon,
  ClipboardCheckIcon,
  Columns3Icon,
  CreditCardIcon,
  EyeIcon,
  HouseIcon,
  LanguagesIcon,
  LayoutGridIcon,
  LinkIcon,
  LockIcon,
  MessagesSquareIcon,
  NotebookPenIcon,
  PaletteIcon,
  SettingsIcon,
  SpeechIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react';
import { useWorkspaceRole } from '@/components/posts/PostsList';
import { buttonVariants } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

function navIconForItem(id: string) {
  switch (id) {
    case 'my-profile':
      return <UserIcon className="size-4" />;
    case 'general':
      return <HouseIcon className="size-4" />;
    case 'preferences':
      return <EyeIcon className="size-4" />;
    case 'applications':
      return <LayoutGridIcon className="size-4" />;
    case 'security':
      return <LockIcon className="size-4" />;
    case 'notifications':
      return <BellIcon className="size-4" />;
    case 'workspace-profile':
      return <Building2Icon className="size-4" />;
    case 'members':
      return <UsersIcon className="size-4" />;
    case 'approvals':
      return <ClipboardCheckIcon className="size-4" />;
    case 'connected-accounts':
      return <LinkIcon className="size-4" />;
    case 'language':
      return <LanguagesIcon className="size-4" />;
    case 'content-dna':
      return <BrainIcon className="size-4" />;
    case 'content-writing-style':
      return <NotebookPenIcon className="size-4" />;
    case 'linkedin-writing-styles':
      return <BriefcaseIcon className="size-4" />;
    case 'brand-kits':
      return <PaletteIcon className="size-4" />;
    case 'auto-plug-comments':
      return <MessagesSquareIcon className="size-4" />;
    case 'billing-subscription':
      return <CreditCardIcon className="size-4" />;
    case 'board-columns':
      return <Columns3Icon className="size-4" />;
    case 'ai-voice-profiles':
      return <SpeechIcon className="size-4" />;
    default:
      return <SettingsIcon className="size-4" />;
  }
}

export function SettingsSubNav() {
  const router = useRouter();
  const normalizedPath = usePathname().replace(/\/$/, '');
  const { isClient } = useWorkspaceRole();
  // The settings of the workspace are for the team
  const sections = SETTINGS_NAV_SECTIONS.filter((section) => !isClient || section.id === 'account');
  const navOptions = sections.flatMap((section) =>
    section.items.map((item) => ({ value: getSettingsHref(item.segmentPath), label: item.label })),
  );

  const renderItem = (item: SettingsNavItemConfig) => {
    const href = getSettingsHref(item.segmentPath);
    const selected = normalizedPath === href.replace(/\/$/, '');

    return (
      <li key={item.id}>
        <Link
          href={href}
          aria-current={selected ? 'page' : undefined}
          className={cn(
            buttonVariants({ variant: selected ? 'secondary' : 'ghost' }),
            'w-full justify-start',
            !selected && 'font-normal text-muted-foreground',
          )}
        >
          {navIconForItem(item.id)}
          {item.label}
        </Link>
      </li>
    );
  };

  const currentHref =
    navOptions.find((option) => option.value.replace(/\/$/, '') === normalizedPath)?.value ?? null;

  return (
    <nav className="shrink-0 bg-card" aria-label="Settings sections">
      {/* Narrow: one picker instead of a long strip of tabs. */}
      <div className="border-b p-3 @4xl/page:hidden">
        <Select
          items={navOptions}
          value={currentHref}
          onValueChange={(href) => {
            if (href) router.push(href);
          }}
        >
          <SelectTrigger className="w-full" aria-label="Settings section">
            <SelectValue placeholder="Choose a section" />
          </SelectTrigger>
          <SelectContent>
            {sections.map((section) => (
              <SelectGroup key={section.id}>
                <SelectLabel>{section.title}</SelectLabel>
                {section.items.map((item) => (
                  <SelectItem key={item.id} value={getSettingsHref(item.segmentPath)}>
                    {navIconForItem(item.id)}
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="hidden h-full w-56 flex-col gap-4 overflow-y-auto border-r p-3 @4xl/page:flex @6xl/page:w-60">
        {sections.map((section) => (
          <div key={section.id}>
            <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{section.title}</p>
            <ul className="flex flex-col gap-0.5">{section.items.map(renderItem)}</ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
