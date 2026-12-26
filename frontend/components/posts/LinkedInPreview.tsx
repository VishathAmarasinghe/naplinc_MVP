'use client';

import * as React from 'react';
import {
  FileTextIcon,
  GlobeIcon,
  MessageSquareIcon,
  MonitorIcon,
  Repeat2Icon,
  SendIcon,
  SmartphoneIcon,
  TabletIcon,
  ThumbsUpIcon,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { getPreviewFrameWidthPx, getSeeMoreCharCutoff, type PreviewDevice } from '@/lib/linkedinPreviewSpec';
import { cn } from '@/lib/utils';
import type { PostMediaItem } from '@/services/postsService';

const DEVICES = [
  { value: 'mobile', label: 'Phone', icon: SmartphoneIcon },
  { value: 'tablet', label: 'Tablet', icon: TabletIcon },
  { value: 'desktop', label: 'Desktop', icon: MonitorIcon },
] as const;

const ACTIONS = [
  { label: 'Like', icon: ThumbsUpIcon },
  { label: 'Comment', icon: MessageSquareIcon },
  { label: 'Repost', icon: Repeat2Icon },
  { label: 'Send', icon: SendIcon },
];

const VISIBLE_IMAGES = 4;

function PreviewMedia({ media, mediaTitle }: { media: PostMediaItem[]; mediaTitle: string | null }) {
  if (!media.length) return null;
  const [first] = media;
  if (first.mimeType === 'application/pdf') {
    return (
      <a
        href={first.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-3 border-y bg-muted px-4 py-6 hover:bg-muted/70"
      >
        <FileTextIcon className="size-8 shrink-0 text-muted-foreground" />
        <span className="min-w-0 wrap-break-word text-sm font-semibold">{mediaTitle || 'Document'}</span>
      </a>
    );
  }
  if (media.length === 1) {
    return <img src={first.url} alt={first.altText} className="max-h-160 w-full bg-muted object-contain" />;
  }
  const more = media.length - VISIBLE_IMAGES;
  return (
    <div className="grid grid-cols-2 gap-0.5">
      {media.slice(0, VISIBLE_IMAGES).map((item, i) => (
        <div
          key={`${item.assetId}-${i}`}
          className={cn('relative aspect-square bg-muted', media.length === 3 && i === 0 && 'col-span-2 aspect-video')}
        >
          <img src={item.url} alt={item.altText} className="size-full object-cover" />
          {more > 0 && i === VISIBLE_IMAGES - 1 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-semibold text-white">
              +{more}
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** The post as it will look on LinkedIn, on three widths. */
export function LinkedInPreview({
  text,
  media,
  mediaTitle,
  authorName,
  authorImageUrl,
}: {
  text: string;
  media: PostMediaItem[];
  mediaTitle: string | null;
  authorName: string;
  authorImageUrl: string | null;
}) {
  const [device, setDevice] = React.useState<PreviewDevice>('mobile');
  const [expanded, setExpanded] = React.useState(false);
  const cutoff = getSeeMoreCharCutoff(device);
  const body = text.trim();
  const isLong = body.length > cutoff;
  const shown = isLong && !expanded ? `${body.slice(0, cutoff).trimEnd()}…` : body;

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        className="self-center"
        value={[device]}
        onValueChange={([next]) => next && setDevice(next as PreviewDevice)}
        aria-label="Preview size"
      >
        {DEVICES.map(({ value, label, icon: Icon }) => (
          <ToggleGroupItem key={value} value={value} aria-label={label}>
            <Icon className="size-4" />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <article
        aria-label="LinkedIn preview"
        className="mx-auto w-full overflow-hidden rounded-xl border bg-card text-card-foreground shadow-md"
        style={{ maxWidth: getPreviewFrameWidthPx(device) }}
      >
        <div className="flex items-start gap-3 p-4">
          <Avatar className="size-12">
            {authorImageUrl ? <AvatarImage src={authorImageUrl} alt="" /> : null}
            <AvatarFallback>{authorName.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-tight font-semibold wrap-break-word">{authorName}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              Now · <GlobeIcon className="size-3.5" aria-hidden />
            </p>
          </div>
        </div>
        <div className="px-4 pb-3 text-sm wrap-break-word whitespace-pre-wrap">
          {shown || <span className="text-muted-foreground">Your post will appear here.</span>}
          {isLong ? (
            <Button variant="ghost" size="xs" className="ml-1" onClick={() => setExpanded((open) => !open)}>
              {expanded ? 'see less' : 'see more'}
            </Button>
          ) : null}
        </div>
        <PreviewMedia media={media} mediaTitle={mediaTitle} />
        <Separator />
        <div className="flex justify-around py-2 text-muted-foreground" aria-hidden>
          {ACTIONS.map(({ label, icon: Icon }) => (
            <div key={label} className="flex flex-1 flex-col items-center gap-0.5">
              <Icon className="size-5" />
              <span className="text-xs">{label}</span>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
