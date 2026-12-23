'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ContentRepurposeSourceCard } from './contentRepurpose/ContentRepurposeSourceCard';
import {
  CONTENT_REPURPOSE_HUB_ORDER,
  CONTENT_REPURPOSE_SOURCES,
  getContentRepurposeSourcePath,
  type ContentRepurposeSourceId,
} from './contentRepurposeRoutes';

export function ContentRepurposeView() {
  const router = useRouter();

  const handleCardClick = (id: ContentRepurposeSourceId) => {
    const path = getContentRepurposeSourcePath(id);
    if (path) router.push(path);
  };

  return (
    <div>
      <div className="grid grid-cols-1 @xl/page:grid-cols-2 @min-[100rem]/page:grid-cols-3 gap-4">
        {CONTENT_REPURPOSE_HUB_ORDER.map((id) => {
          const source = CONTENT_REPURPOSE_SOURCES[id];
          return (
            <ContentRepurposeSourceCard
              key={id}
              sourceId={source.id}
              title={source.title}
              description={source.description}
              tags={source.tags}
              premium={source.premium}
              onClick={() => handleCardClick(id)}
            />
          );
        })}
      </div>
    </div>
  );
}
