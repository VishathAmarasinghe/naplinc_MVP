'use client';
import { ExternalLinkIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();

export default function NaplincStudioPage() {
  if (!STUDIO_URL) {
    return (
      <div className="p-6">
        <div className="flex flex-col gap-4">
          <h5 className="text-xl tracking-tight font-semibold">Naplinc Studio</h5>
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription>
              `NEXT_PUBLIC_STUDIO_URL` is not configured. Set it to your Excalidraw app URL to load
              the studio here.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex flex-col gap-4">
        <h5 className="text-xl tracking-tight font-semibold">Naplinc Studio</h5>
        <p className="text-sm text-muted-foreground">
          Studio now opens directly in a new tab. Use the button below if you opened this page
          manually.
        </p>
        <Button
          render={<a href={STUDIO_URL} target="_blank" rel="noopener noreferrer" />}
          nativeButton={false}
          className="self-start"
        >
          Open Naplinc Studio <ExternalLinkIcon data-icon="inline-end" />
        </Button>
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>No embedded iframe is used on this page.</AlertDescription>
        </Alert>
      </div>
    </div>
  );
}
