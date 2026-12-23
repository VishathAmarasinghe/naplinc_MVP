'use client';

import * as React from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export type RepurposeAnalyzeAsyncNoticeProps = {
  /** e.g. "documents" or "web pages" */
  subjectLabel: string;
};

/**
 * Shown during long-running repurpose analysis (documents or web).
 * Analysis may continue in the background when Redis + worker are enabled.
 */
export function RepurposeAnalyzeAsyncNotice({ subjectLabel }: RepurposeAnalyzeAsyncNoticeProps) {
  return (
    <Alert variant="info" className="mt-4">
      <AlertDescription>
        <AlertTitle>This may take a few minutes</AlertTitle>
        <p className="text-sm text-muted-foreground">
          We are building your intelligence layer from your {subjectLabel}. You can grab a coffee or
          work elsewhere — we keep analyzing in the background. Return to this workspace and open
          the same session (the link in your browser address bar saves your session) to see results
          when ready.
        </p>
      </AlertDescription>
    </Alert>
  );
}
