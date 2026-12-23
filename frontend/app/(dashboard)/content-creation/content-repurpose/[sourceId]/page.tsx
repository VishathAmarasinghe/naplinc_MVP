'use client';

import { Suspense } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import LayoutWrapper from '../../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { DocumentsRepurposeView } from '@/components/contentCreation/contentRepurpose/documents/DocumentsRepurposeView';
import { WebContentRepurposeView } from '@/components/contentCreation/contentRepurpose/webContent/WebContentRepurposeView';
import { NotesRepurposeView } from '@/components/contentCreation/contentRepurpose/notes/NotesRepurposeView';
import { ContentRepurposeWorkflowPlaceholder } from '@/components/contentCreation/contentRepurpose/ContentRepurposeWorkflowPlaceholder';
import {
  CONTENT_REPURPOSE_HUB_PATH,
  getContentRepurposeSourceBySlug,
} from '@/components/contentCreation/contentRepurposeRoutes';
import { useLayoutChrome } from '@/contexts/LayoutChromeContext';
import { isFromScratchImmersiveSearchParams } from '@/components/contentCreation/postGenerationRoutes';
import { cn } from '@/lib/utils';

function ContentRepurposeSourcePageBody() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const params = useParams();
  const sourceId = typeof params.sourceId === 'string' ? params.sourceId : '';
  const source = getContentRepurposeSourceBySlug(sourceId);
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);
  const { hideChrome } = useLayoutChrome();

  const immersiveUrl = isFromScratchImmersiveSearchParams(searchParams);
  const immersiveLayout = hideChrome || immersiveUrl;
  const isDocuments = source?.id === 'documents';
  const isWebContent = source?.id === 'web-content';
  const isNotes = source?.id === 'notes';
  const immersiveFullBleed = isDocuments || isWebContent || isNotes;

  useEffect(() => {
    if (!source) {
      router.replace(CONTENT_REPURPOSE_HUB_PATH);
    }
  }, [source, router]);

  if (!source) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex-1 min-h-0 w-full self-stretch flex flex-col overflow-auto',
        immersiveLayout && immersiveFullBleed && 'max-w-full',
        immersiveLayout && immersiveFullBleed ? 'p-0' : 'px-4 pt-3 pb-4 lg:px-6 lg:pb-6',
      )}
    >
      {!immersiveLayout || !immersiveFullBleed ? (
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/"
          showTitle
          title={source.title}
          description={source.description}
          breadcrumbs={[
            { id: 'home', label: 'Home', path: '/' },
            { id: 'content-creation', label: 'Content Creation', path: '/content-creation' },
            {
              id: 'content-repurpose',
              label: 'Content Repurpose',
              path: CONTENT_REPURPOSE_HUB_PATH,
            },
            { id: source.id, label: source.title, path: source.path },
          ]}
        />
      ) : null}
      <div
        className={cn(
          immersiveLayout && immersiveFullBleed ? 'flex-none' : 'flex-1',
          immersiveLayout && immersiveFullBleed ? 'min-h-min' : 'min-h-0',
          immersiveLayout && immersiveFullBleed ? '' : 'mt-3',
        )}
      >
        {isDocuments ? (
          <DocumentsRepurposeView />
        ) : isWebContent ? (
          <WebContentRepurposeView />
        ) : isNotes ? (
          <NotesRepurposeView />
        ) : (
          <ContentRepurposeWorkflowPlaceholder source={source} />
        )}
      </div>
    </div>
  );
}

export default function ContentRepurposeSourcePage() {
  return (
    <LayoutWrapper>
      <Suspense fallback={<div className="flex-1 min-h-80 md:min-h-120 w-full bg-background" />}>
        <ContentRepurposeSourcePageBody />
      </Suspense>
    </LayoutWrapper>
  );
}
