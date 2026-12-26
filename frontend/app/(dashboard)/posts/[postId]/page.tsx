'use client';

import { useParams } from 'next/navigation';
import LayoutWrapper from '../../../layout-wrapper';
import { PostPage } from '@/components/posts/PostPage';

export default function Page() {
  const { postId } = useParams<{ postId: string }>();
  return (
    <LayoutWrapper>
      <PostPage postId={postId} />
    </LayoutWrapper>
  );
}
