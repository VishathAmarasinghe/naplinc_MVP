'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import LayoutWrapper from '../../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { TextPostGenerationView } from '@/components/contentCreation';
import {
  POST_GENERATION_METHODS,
  isFromScratchImmersiveSearchParams,
} from '@/components/contentCreation/postGenerationRoutes';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { cn } from '@/lib/utils';

const method = POST_GENERATION_METHODS.scratch;

function PostGenerationFromScratchBody() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);
  const { hideChrome } = useLayoutChrome();

  /** URL mirrors agent/preview phases (`?editor=1` or `?view=post-editor`) so this shell can hide breadcrumbs before context updates land. */
  const immersiveUrl = isFromScratchImmersiveSearchParams(searchParams);
  const immersiveLayout = hideChrome || immersiveUrl;

  return (
    <div
      className={cn(
        'flex-1 min-h-0 w-full self-stretch flex flex-col',
        immersiveLayout && 'max-w-full',
        immersiveLayout ? 'p-0' : 'px-4 pt-3 pb-4 lg:px-6 lg:pb-6',
        immersiveLayout ? 'overflow-hidden' : 'overflow-auto',
      )}
    >
      {!immersiveLayout ? (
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
            { id: method.id, label: method.title, path: method.path },
          ]}
        />
      ) : null}
      <TextPostGenerationView />
    </div>
  );
}

export default function PostGenerationFromScratchPage() {
  return (
    <LayoutWrapper>
      <Suspense fallback={<div className="flex-1 min-h-80 md:min-h-120 w-full bg-background" />}>
        <PostGenerationFromScratchBody />
      </Suspense>
    </LayoutWrapper>
  );
}
