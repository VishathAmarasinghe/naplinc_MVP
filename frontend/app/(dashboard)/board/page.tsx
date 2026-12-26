'use client';

import { Suspense } from 'react';
import LayoutWrapper from '../../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { PageTitle } from '@/components/layout/PageTitle';
import { BoardPage } from '@/components/posts/board/Board';

export default function Page() {
  return (
    <LayoutWrapper>
      <DashboardPageBox className="flex flex-col overflow-hidden">
        <PageTitle className="mb-4 shrink-0" title="Board" description="All posts of this workspace by their status." />
        <Suspense>
          <BoardPage />
        </Suspense>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
