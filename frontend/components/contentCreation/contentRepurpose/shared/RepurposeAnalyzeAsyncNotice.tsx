'use client';

import * as React from 'react';
import { Alert, AlertTitle, Typography } from '@mui/material';
import { Coffee } from 'lucide-react';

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
    <Alert
      severity="info"
      icon={<Coffee size={20} aria-hidden />}
      sx={{ mt: 2, borderRadius: 1.5 }}
    >
      <AlertTitle sx={{ fontWeight: 600 }}>This may take a few minutes</AlertTitle>
      <Typography variant="body2" color="text.secondary">
        We are building your intelligence layer from your {subjectLabel}. You can grab a coffee or
        work elsewhere — we keep analyzing in the background. Return to this workspace and open the
        same session (the link in your browser address bar saves your session) to see results when
        ready.
      </Typography>
    </Alert>
  );
}
