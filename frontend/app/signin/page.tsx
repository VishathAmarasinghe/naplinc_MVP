import { Suspense } from 'react';
import SignInView from './SignInView';

export const metadata = {
  title: 'Sign In | Naplinc',
  description: 'Sign in to your Naplinc account',
};

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInView />
    </Suspense>
  );
}
