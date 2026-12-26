'use client';

import LayoutWrapper from '../../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { PageTitle } from '@/components/layout/PageTitle';
import { WaitingForMe } from '@/components/posts/approval/WaitingForMe';

export default function Page() {
  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <PageTitle className="mb-5" title="Waiting for me" description="Posts that need your review, the most urgent first." />
        <WaitingForMe />
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
