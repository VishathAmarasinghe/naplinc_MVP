import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/** Primary submit for auth forms: spinner, busy label and no double submits while loading. */
export function AuthSubmitButton({
  loading,
  loadingText,
  disabled,
  children,
}: {
  loading: boolean;
  loadingText: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      size="lg"
      className="w-full"
      disabled={loading || disabled}
      aria-busy={loading}
    >
      {loading ? <Spinner data-icon="inline-start" /> : null}
      {loading ? loadingText : children}
    </Button>
  );
}
