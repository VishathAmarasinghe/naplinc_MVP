import type { Metadata } from 'next';
import { ReviewPage } from '@/components/review/ReviewPage';

/** The address holds the key to the review: no other site and no search engine may learn it. */
export const metadata: Metadata = {
  title: 'Review a LinkedIn post · Naplinc',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReviewPage key={token} token={token} />;
}
