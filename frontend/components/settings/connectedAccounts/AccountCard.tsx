'use client';

import { EllipsisVerticalIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface AccountCardProps {
  name: string;
  headline: string;
  avatarUrl?: string;
  onRemove: () => void;
  onReconnect: () => void;
}

export function AccountCard({
  name,
  headline,
  avatarUrl,
  onRemove,
  onReconnect,
}: AccountCardProps) {
  return (
    <div className="border bg-card text-card-foreground p-4 rounded-lg flex items-center gap-4 hover:bg-muted hover:shadow-sm">
      <Avatar className="rounded-lg after:rounded-lg size-12 shrink-0">
        <AvatarImage src={avatarUrl} alt={name} className="rounded-lg" />
        <AvatarFallback className="rounded-lg">{name.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate font-medium">{name}</p>
        <span className="text-xs truncate text-muted-foreground block">{headline}</span>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label={`Actions for ${name}`}
            />
          }
        >
          <EllipsisVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onReconnect}>
              <RefreshCwIcon />
              Reconnect account
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              <Trash2Icon />
              Remove account
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
