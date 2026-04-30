import { Suspense } from 'react';

import SignUpView from './SignUpView';

export const metadata = {
  title: 'Create Account | Naplinc',
  description: 'Create your Naplinc account and supercharge your LinkedIn content',
};

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUpView />
    </Suspense>
  );
}
