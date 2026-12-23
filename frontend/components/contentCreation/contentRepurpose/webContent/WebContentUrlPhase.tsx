'use client';

import * as React from 'react';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import { WEB_CONTENT_MAX_URLS } from './webContentConstants';
import type { WebUrlItem } from './webContentTypes';
import { isDuplicateWebUrl, validateWebContentUrl } from './webUrlValidation';
import { WebContentUrlInputSection } from './WebContentUrlInputSection';
import { GlobeIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';

export type WebContentUrlPhaseProps = {
  urls: WebUrlItem[];
  analyzing: boolean;
  onUrlsChange: (urls: WebUrlItem[]) => void;
  onAnalyze: () => void;
  latestSessionSlot?: React.ReactNode;
};

export function WebContentUrlPhase({
  urls,
  analyzing,
  onUrlsChange,
  onAnalyze,
  latestSessionSlot,
}: WebContentUrlPhaseProps) {
  const [draft, setDraft] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | null>(null);

  const tryAddUrl = () => {
    setFieldError(null);
    const result = validateWebContentUrl(draft);
    if (!result.ok) {
      setFieldError(result.message);
      return;
    }
    if (urls.length >= WEB_CONTENT_MAX_URLS) {
      emitToast(`You can add up to ${WEB_CONTENT_MAX_URLS} URLs.`, 'warning');
      return;
    }
    if (isDuplicateWebUrl(urls, result.normalizedUrl)) {
      setFieldError('This URL is already in your list.');
      return;
    }
    onUrlsChange([
      ...urls,
      {
        id: nanoid(),
        url: result.normalizedUrl,
        hostname: result.hostname,
      },
    ]);
    setDraft('');
  };

  const removeUrl = (id: string) => {
    onUrlsChange(urls.filter((u) => u.id !== id));
  };

  const canAnalyze = urls.length > 0 && !analyzing;
  const atUrlLimit = urls.length >= WEB_CONTENT_MAX_URLS;

  return (
    <div className="flex flex-col gap-6 max-w-none">
      {latestSessionSlot}

      <WebContentUrlInputSection
        draft={draft}
        onDraftChange={setDraft}
        onAddUrl={tryAddUrl}
        fieldError={fieldError}
        onClearError={() => setFieldError(null)}
        disabled={analyzing}
        atUrlLimit={atUrlLimit}
      />

      {urls.length > 0 ? (
        <div className="border bg-card text-card-foreground rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b">
            <span className="text-xs font-semibold uppercase">
              Pages to analyze ({urls.length}/{WEB_CONTENT_MAX_URLS})
            </span>
          </div>
          <ItemGroup className="gap-0 p-1">
            {urls.map((item) => (
              <Item key={item.id} size="sm">
                <ItemMedia variant="icon">
                  <GlobeIcon className="text-primary" />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>{item.hostname}</ItemTitle>
                  <ItemDescription className="break-all">{item.url}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${item.hostname}`}
                    onClick={() => removeUrl(item.id)}
                    disabled={analyzing}
                  >
                    <Trash2Icon />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </div>
      ) : null}

      <div>
        <Button size="lg" className="min-w-50 mb-4" disabled={!canAnalyze} onClick={onAnalyze}>
          <SparklesIcon data-icon="inline-start" />
          {analyzing ? 'Analyzing…' : 'Analyze Web Pages'}
        </Button>
      </div>
    </div>
  );
}
