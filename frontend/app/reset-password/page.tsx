import { Suspense } from 'react';
import ResetPasswordView from './ResetPasswordView';

export const metadata = {
  title: 'Reset Password | Naplinc',
  description: 'Set a new password for your Naplinc account',
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordView />
    </Suspense>
  );
}
