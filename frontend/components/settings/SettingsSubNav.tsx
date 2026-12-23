'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
import { buttonVariants } from '@/components/ui/button';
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
  const normalizedPath = usePathname().replace(/\/$/, '');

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
            'justify-start md:w-full',
            !selected && 'font-normal text-muted-foreground',
          )}
        >
          {navIconForItem(item.id)}
          {item.label}
        </Link>
      </li>
    );
  };

  return (
    <nav
      className="flex shrink-0 gap-1 overflow-x-auto border-b bg-card p-2 md:w-60 md:flex-col md:gap-4 md:overflow-x-hidden md:overflow-y-auto md:border-r md:border-b-0 md:p-3"
      aria-label="Settings sections"
    >
      {SETTINGS_NAV_SECTIONS.map((section) => (
        <div key={section.id}>
          <p className="hidden px-2.5 pb-1 text-xs font-medium text-muted-foreground md:block">
            {section.title}
          </p>
          <ul className="flex gap-1 md:flex-col md:gap-0.5">{section.items.map(renderItem)}</ul>
        </div>
      ))}
    </nav>
  );
}
