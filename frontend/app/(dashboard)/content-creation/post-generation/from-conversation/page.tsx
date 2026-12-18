'use client';

import { Suspense } from 'react';
import { Box } from '@mui/material';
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
import { dashboardPagePaddingSx } from '@/constants/layout';

const method = POST_GENERATION_METHODS.conversation;

function IdeationChatPageBody() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);
  const { hideChrome } = useLayoutChrome();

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
        height: immersiveLayout ? '100dvh' : { xs: 'calc(100dvh - 64px)', md: 'calc(100dvh - 72px)' },
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {!immersiveLayout ? (
        <Box
          sx={{
            flexShrink: 0,
            px: dashboardPagePaddingSx.px,
            pt: dashboardPagePaddingSx.pt,
            pb: 0,
          }}
        >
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
        </Box>
      ) : null}
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', mt: immersiveLayout ? 0 : 0 }}>
        <ConversationView />
      </Box>
    </Box>
  );
}

export default function IdeationChatPage() {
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
        <IdeationChatPageBody />
      </Suspense>
    </LayoutWrapper>
  );
}
