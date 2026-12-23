'use client';

import {
  BellIcon,
  FlowerIcon,
  GlobeIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
  UsersIcon,
} from 'lucide-react';
import { useColorMode } from '@/components/ThemeProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { NotificationItem, TopbarProps } from './types';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

const NOTIFICATION_META = {
  notifications: { label: 'Notifications', icon: BellIcon },
  people: { label: 'People', icon: UsersIcon },
  flower: { label: 'Updates', icon: FlowerIcon },
} as const;

const FALLBACK_TEAM = { id: '-', name: 'Workspace', plan: 'Free' };

function NotificationButton({
  item,
  onClick,
}: {
  item: NotificationItem;
  onClick?: (id: NotificationItem['id']) => void;
}) {
  const { label, icon: Icon } = NOTIFICATION_META[item.id];
  const count = item.count ?? 0;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={count ? `${label}, ${count} new` : label}
            onClick={() => (onClick ? onClick(item.id) : item.onClick?.())}
          />
        }
      >
        <Icon />
        {count ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-medium text-destructive-foreground"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function Topbar({
  team,
  teams = [],
  onTeamChange,
  onAddWorkspace,
  searchPlaceholder = 'Search',
  searchShortcut = '⌘K',
  onSearchClick,
  language = 'en',
  onLanguageChange,
  languages = [],
  notifications = [],
  onNotificationClick,
}: TopbarProps) {
  const { mode, toggleColorMode } = useColorMode();
  const currentLanguage = languages.find((lang) => lang.code === language) ?? languages[0];
  const themeLabel = mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-card px-4 lg:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-auto" />
      <WorkspaceSwitcher
        team={team ?? teams[0] ?? FALLBACK_TEAM}
        teams={teams}
        onTeamChange={onTeamChange}
        onAddWorkspace={onAddWorkspace}
      />

      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="outline"
          className="mr-1 text-muted-foreground"
          aria-label={searchPlaceholder}
          onClick={onSearchClick}
        >
          <SearchIcon data-icon="inline-start" />
          <span className="hidden lg:inline">{searchPlaceholder}</span>
          <kbd className="hidden rounded border bg-muted px-1 font-sans text-[0.625rem] lg:inline">
            {searchShortcut}
          </kbd>
        </Button>

        {languages.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:inline-flex"
                  aria-label="Language"
                />
              }
            >
              {currentLanguage?.flag ?? <GlobeIcon />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Language</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={language}
                  onValueChange={(code) => onLanguageChange?.(code)}
                >
                  {languages.map((lang) => (
                    <DropdownMenuRadioItem key={lang.code} value={lang.code} closeOnClick>
                      {lang.flag}
                      {lang.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        <div className="hidden items-center gap-1 sm:flex">
          {notifications.map((item) => (
            <NotificationButton key={item.id} item={item} onClick={onNotificationClick} />
          ))}
        </div>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={themeLabel}
                onClick={toggleColorMode}
              />
            }
          >
            {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
          </TooltipTrigger>
          <TooltipContent side="bottom">{themeLabel}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
