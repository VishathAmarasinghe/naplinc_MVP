'use client';

import * as React from 'react';
import type { PostBrief } from '../documents/documentsTypes';
import { briefItemCount } from '../documents/postBriefHelpers';

export type RepurposeGenerateBriefSummaryProps = {
  brief: PostBrief;
};

export function RepurposeGenerateBriefSummary({ brief }: RepurposeGenerateBriefSummaryProps) {
  const count = briefItemCount(brief);

  if (count === 0 && !brief.direction) {
    return null;
  }

  return (
    <div className="border text-card-foreground p-4 rounded-xl bg-primary/4 border-primary/15">
      <span className="text-xs font-semibold uppercase mb-2 block">
        From your post brief ({count} item{count === 1 ? '' : 's'})
      </span>
      {brief.direction ? (
        <p className="text-sm mb-2 font-medium">Direction: {brief.direction}</p>
      ) : null}
      {brief.items.length > 0 ? (
        <ul className="flex flex-col gap-1 m-0 pl-4.5">
          {brief.items.map((item) => (
            <li className="text-sm text-muted-foreground" key={item.id}>
              {item.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
