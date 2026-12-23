'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { useRedirectWhenSignedIn } from '@/components/auth/useRedirectWhenSignedIn';
import SignInCard from './components/SignInCard';

export default function SignInView() {
  useRedirectWhenSignedIn();

  return (
    <AuthShell>
      <SignInCard />
    </AuthShell>
  );
}
