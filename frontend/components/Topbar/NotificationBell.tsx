'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { BellIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { formatDateTime } from '@/lib/posts/postText';
import { cn } from '@/lib/utils';
import { notificationsService, type AppNotification } from '@/services/notificationsService';

const REFRESH_MS = 60_000;

function sentence({ type, data }: AppNotification): string {
  switch (type) {
    case 'POST_COMMENT':
      return `${data.actorName} commented on your post`;
    case 'APPROVAL_REQUESTED':
      return `${data.actorName} asks you to review a post`;
    case 'APPROVAL_REMINDER':
      return `${data.actorName} still waits for your review`;
    case 'APPROVAL_CANCELLED':
      // With a step it is for the writer: nobody was left to ask
      return data.stepName ? 'The review of your post has stopped' : `${data.actorName} ended a review you were asked for`;
    case 'POST_APPROVED':
      return `${data.actorName} approved your post`;
    case 'CHANGES_REQUESTED':
      return `${data.actorName} asks for changes to your post`;
  }
}

/** The number of unread notifications, kept fresh while the window is visible. */
function useUnreadCount() {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      notificationsService.unreadCount().then(
        (next) => !cancelled && setCount(next),
        () => {}, // The next round tries again
      );
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return [count, setCount] as const;
}

export function NotificationBell() {
  const router = useRouter();
  const [count, setCount] = useUnreadCount();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<AppNotification[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  const load = () => {
    setFailed(false);
    notificationsService.list().then(setItems, () => setFailed(true));
  };

  const markRead = (which: { ids: string[] } | { all: true }) => {
    const readAt = new Date().toISOString();
    setItems(
      (present) =>
        present?.map((item) => ('all' in which || which.ids.includes(item.id) ? { ...item, readAt } : item)) ?? null,
    );
    // If it fails, the number stays as it was
    notificationsService.markRead(which).then(setCount, () => {});
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) load();
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={count ? `Notifications, ${count} new` : 'Notifications'}
          />
        }
      >
        <BellIcon />
        {count ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-medium text-destructive-foreground"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-88 max-w-[calc(100vw-1rem)] gap-0 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <PopoverTitle>Notifications</PopoverTitle>
          <Button variant="ghost" size="xs" disabled={!count} onClick={() => markRead({ all: true })}>
            Mark all as read
          </Button>
        </div>
        {failed ? (
          <div className="flex flex-col items-center gap-2 p-6 text-muted-foreground">
            The notifications could not be loaded.
            <Button variant="outline" size="sm" onClick={load}>
              Try again
            </Button>
          </div>
        ) : !items ? (
          <p className="p-6 text-center text-muted-foreground">Loading…</p>
        ) : !items.length ? (
          <p className="p-6 text-center text-muted-foreground">Nothing new.</p>
        ) : (
          <ul className="max-h-[min(28rem,70svh)] divide-y overflow-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left outline-none hover:bg-muted focus-visible:bg-muted"
                  onClick={() => {
                    if (!item.readAt) markRead({ ids: [item.id] });
                    setOpen(false);
                    if (item.postId) router.push(`/posts/${item.postId}?workspace=${item.workspaceId}`);
                  }}
                >
                  <span
                    className={cn('mt-1.5 size-2 shrink-0 rounded-full', !item.readAt && 'bg-primary')}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block wrap-break-word', !item.readAt && 'font-medium')}>
                      {item.readAt ? null : <span className="sr-only">New: </span>}
                      {sentence(item)}
                    </span>
                    <span className="line-clamp-2 block wrap-break-word text-muted-foreground">{item.data.excerpt}</span>
                    <span className="block text-xs text-muted-foreground">
                      {item.workspaceName} · {formatDateTime(item.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
