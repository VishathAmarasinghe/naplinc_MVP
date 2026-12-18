'use client';

import { Suspense } from 'react';
import { Box } from '@mui/material';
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
import { dashboardPagePaddingSx } from '@/constants/layout';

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
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        width: '100%',
        maxWidth: immersiveLayout ? '100%' : undefined,
        alignSelf: 'stretch',
        display: 'flex',
        flexDirection: 'column',
        ...(immersiveLayout ? { p: 0 } : dashboardPagePaddingSx),
        overflow: immersiveLayout ? 'hidden' : 'auto',
        boxSizing: 'border-box',
      }}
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
    </Box>
  );
}

export default function PostGenerationFromScratchPage() {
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
        <PostGenerationFromScratchBody />
      </Suspense>
    </LayoutWrapper>
  );
}
