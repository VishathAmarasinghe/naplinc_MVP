'use client';

import { useEffect } from 'react';
import { notFound, useParams, usePathname, useRouter } from 'next/navigation';
import LayoutWrapper from '../../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import {
  getPostGenerationLegacyRedirect,
  getPostGenerationMethodBySlug,
} from '@/components/contentCreation/postGenerationRoutes';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';

export default function PostGenerationMethodPage() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const methodId = typeof params.methodId === 'string' ? params.methodId : '';
  const legacyRedirect = getPostGenerationLegacyRedirect(methodId);
  const method = getPostGenerationMethodBySlug(methodId);

  useEffect(() => {
    if (legacyRedirect) {
      router.replace(legacyRedirect);
    }
  }, [legacyRedirect, router]);

  if (legacyRedirect) {
    return null;
  }

  if (!method) {
    notFound();
  }

  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/"
          showTitle={true}
          title={method.title}
          breadcrumbs={[
            { id: 'home', label: 'Home', path: '/' },
            {
              id: 'content-creation',
              label: 'Content Creation',
              path: '/content-creation/post-generation',
            },
            {
              id: 'post-generation',
              label: 'Post Generation',
              path: '/content-creation/post-generation',
            },
            { id: method.id, label: method.title, path: method.path },
          ]}
        />
        <div className="mt-3">
          <p className="text-sm text-muted-foreground">
            {method.title} workspace will be available here soon.
          </p>
        </div>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
