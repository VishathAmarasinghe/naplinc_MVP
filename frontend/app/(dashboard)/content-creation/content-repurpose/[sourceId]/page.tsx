'use client';

import { Suspense } from 'react';
import { Box } from '@mui/material';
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
import { dashboardContentBelowHeaderSx, dashboardPagePaddingSx } from '@/constants/layout';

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
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        width: '100%',
        maxWidth: immersiveLayout && immersiveFullBleed ? '100%' : undefined,
        alignSelf: 'stretch',
        display: 'flex',
        flexDirection: 'column',
        ...(immersiveLayout && immersiveFullBleed ? { p: 0 } : dashboardPagePaddingSx),
        overflow: 'auto',
        boxSizing: 'border-box',
      }}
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
      <Box
        sx={{
          flex: immersiveLayout && immersiveFullBleed ? 'none' : 1,
          minHeight: immersiveLayout && immersiveFullBleed ? 'min-content' : 0,
          ...(immersiveLayout && immersiveFullBleed ? {} : dashboardContentBelowHeaderSx),
        }}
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
      </Box>
    </Box>
  );
}

export default function ContentRepurposeSourcePage() {
  return (
    <LayoutWrapper>
      <Suspense
        fallback={
          <Box
            sx={{
              flex: 1,
              minHeight: { xs: 320, md: 480 },
              width: '100%',
              bgcolor: 'background.default',
            }}
          />
        }
      >
        <ContentRepurposeSourcePageBody />
      </Suspense>
    </LayoutWrapper>
  );
}
