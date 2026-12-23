'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import { AuthHeading, AuthShell } from '@/components/auth/AuthShell';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import authService from '@/services/authService';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';

export default function ResetPasswordView() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const token = searchParams.get('token');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [success, setSuccess] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      emitToast('Passwords do not match.', 'error');
      return;
    }
    if (password.length < 8) {
      emitToast('Password must be at least 8 characters.', 'error');
      return;
    }

    setLoading(true);

    try {
      await authService.resetPassword({ token, password });
      emitToast('Password reset successfully. You can sign in now.', 'success');
      setSuccess(true);
      setTimeout(() => router.push('/signin'), 3000);
    } catch (err: unknown) {
      emitToast(APIService.getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell>
        <FieldGroup>
          <AuthHeading title="Reset link not valid" description="Request a new link to continue" />
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>Invalid or missing reset token.</AlertDescription>
          </Alert>
          <Button variant="outline" render={<Link href="/signin" />} nativeButton={false}>
            Back to sign in
          </Button>
        </FieldGroup>
      </AuthShell>
    );
  }

  const locked = loading || success;

  return (
    <AuthShell>
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          <AuthHeading title="New password" description="Enter your new password below" />
          {success ? (
            <Alert variant="success">
              <CircleCheckIcon />
              <AlertDescription>Password updated. Redirecting to sign in…</AlertDescription>
            </Alert>
          ) : null}
          <Field data-disabled={locked}>
            <FieldLabel htmlFor="password">New password</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={locked}
            />
            <FieldDescription>Must be at least 8 characters long.</FieldDescription>
          </Field>
          <Field data-disabled={locked}>
            <FieldLabel htmlFor="confirmPassword">Confirm new password</FieldLabel>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              disabled={locked}
            />
          </Field>
          <Field>
            <AuthSubmitButton loading={loading} loadingText="Resetting…" disabled={success}>
              Reset password
            </AuthSubmitButton>
          </Field>
        </FieldGroup>
      </form>
    </AuthShell>
  );
}
