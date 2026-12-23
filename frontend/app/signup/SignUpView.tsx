'use client';

import { AuthShell } from '@/components/auth/AuthShell';
import { useRedirectWhenSignedIn } from '@/components/auth/useRedirectWhenSignedIn';
import SignUpCard from './components/SignUpCard';

export default function SignUpView() {
  useRedirectWhenSignedIn();

  return (
    <AuthShell>
      <SignUpCard />
    </AuthShell>
  );
}
