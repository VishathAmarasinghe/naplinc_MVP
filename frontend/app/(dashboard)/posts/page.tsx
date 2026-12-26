'use client';

import { Suspense } from 'react';
import LayoutWrapper from '../../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { PageTitle } from '@/components/layout/PageTitle';
import { PostsList } from '@/components/posts/PostsList';

export default function Page() {
  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <PageTitle className="mb-5" title="Posts" description="The posts of this workspace that you can see, newest change first." />
        <Suspense>
          <PostsList />
        </Suspense>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
