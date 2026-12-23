'use client';

import { useSearchParams } from 'next/navigation';
import { GoogleIcon, LinkedInIcon } from '@/components/icons/brand-icons';
import { Button } from '@/components/ui/button';
import { Field, FieldSeparator } from '@/components/ui/field';

type Provider = 'google' | 'linkedin';

/** Google and LinkedIn sign-in. `canContinue` can block the redirect (e.g. until terms are accepted). */
export function SocialAuthButtons({
  verb,
  canContinue,
}: {
  verb: 'Sign in' | 'Sign up';
  canContinue?: () => boolean;
}) {
  const searchParams = useSearchParams();

  const start = (provider: Provider) => {
    if (canContinue && !canContinue()) return;
    const query = searchParams.toString();
    const base = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5500/api'}/auth/${provider}`;
    window.location.href = query ? `${base}?${query}` : base;
  };

  return (
    <>
      <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
        Or continue with
      </FieldSeparator>
      <Field className="grid grid-cols-2 gap-3">
        <Button
          variant="outline"
          aria-label={`${verb} with Google`}
          onClick={() => start('google')}
        >
          <GoogleIcon data-icon="inline-start" />
          Google
        </Button>
        <Button
          variant="outline"
          aria-label={`${verb} with LinkedIn`}
          onClick={() => start('linkedin')}
        >
          <LinkedInIcon data-icon="inline-start" />
          LinkedIn
        </Button>
      </Field>
    </>
  );
}
