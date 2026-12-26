'use client';

import { Suspense } from 'react';
import LayoutWrapper from '../../../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { PageTitle } from '@/components/layout/PageTitle';
import { WritePost } from '@/components/posts/WritePost';

export default function Page() {
  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <PageTitle className="mb-5" title="Write post" description="How do you want to start?" />
        <Suspense>
          <WritePost />
        </Suspense>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
