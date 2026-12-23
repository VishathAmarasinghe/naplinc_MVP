'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import LayoutWrapper from '../../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { ConversationView, IDEATION_CHAT_PRODUCT } from '@/components/contentCreation/conversation';
import {
  POST_GENERATION_METHODS,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { cn } from '@/lib/utils';

const method = POST_GENERATION_METHODS.conversation;

function IdeationChatPageBody() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);
  const { hideChrome } = useLayoutChrome();

  const immersiveUrl = isFromScratchImmersiveSearchParams(searchParams);
  const immersiveLayout = hideChrome || immersiveUrl;

  return (
    <div
      className={cn(
        'flex-1 min-h-0 w-full self-stretch flex flex-col overflow-hidden',
        immersiveLayout && 'max-w-full',
        immersiveLayout && 'h-dvh',
      )}
    >
      {!immersiveLayout ? (
        <div className="shrink-0 px-4 pt-3 lg:px-6">
          <ContentHeader
            sections={sampleMenuData}
            activeItemId={activeItemId}
            activeSubItemId={activeSubItemId}
            homeLabel="Home"
            homePath="/"
            showTitle={false}
            breadcrumbs={[
              { id: 'home', label: 'Home', path: '/' },
              {
                id: 'post-generation',
                label: 'Post Generation',
                path: '/content-creation/post-generation',
              },
              { id: method.id, label: IDEATION_CHAT_PRODUCT.title, path: method.path },
            ]}
          />
        </div>
      ) : null}
      <div className="flex-1 min-h-0 overflow-hidden mt-0">
        <ConversationView />
      </div>
    </div>
  );
}

export default function IdeationChatPage() {
  return (
    <LayoutWrapper>
      <Suspense fallback={<div className="flex-1 min-h-80 md:min-h-120 w-full bg-background" />}>
        <IdeationChatPageBody />
      </Suspense>
    </LayoutWrapper>
  );
}
