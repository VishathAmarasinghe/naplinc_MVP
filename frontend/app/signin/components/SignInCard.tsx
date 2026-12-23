'use client';

import * as React from 'react';
import Link from 'next/link';
import { AuthHeading } from '@/components/auth/AuthShell';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearError, login, selectAuth } from '@/store/slices/auth';
import ForgotPasswordDialog from './ForgotPasswordDialog';

type Errors = { email?: string; password?: string };

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!/\S+@\S+\.\S+/.test(email)) errors.email = 'Please enter a valid email address.';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters long.';
  return errors;
}

export default function SignInCard() {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector(selectAuth);
  const [errors, setErrors] = React.useState<Errors>({});
  const [forgotOpen, setForgotOpen] = React.useState(false);

  React.useEffect(() => {
    return () => {
      dispatch(clearError());
    };
  }, [dispatch]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');
    const nextErrors = validate(email, password);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    dispatch(login({ email, password }));
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          <AuthHeading title="Welcome back" description="Sign in to continue to Naplinc" />
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
              required
              aria-invalid={!!errors.email}
            />
            <FieldError>{errors.email}</FieldError>
          </Field>
          <Field data-invalid={!!errors.password}>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => setForgotOpen(true)}
              >
                Forgot your password?
              </Button>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              aria-invalid={!!errors.password}
            />
            <FieldError>{errors.password}</FieldError>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="remember" name="remember" value="remember" />
            <FieldLabel htmlFor="remember" className="font-normal">
              Remember me
            </FieldLabel>
          </Field>
          <Field>
            <AuthSubmitButton loading={loading} loadingText="Signing in…">
              Sign in
            </AuthSubmitButton>
          </Field>
          <SocialAuthButtons verb="Sign in" />
          <FieldDescription className="text-center">
            Don&apos;t have an account? <Link href="/signup">Sign up</Link>
          </FieldDescription>
        </FieldGroup>
      </form>
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </>
  );
}
