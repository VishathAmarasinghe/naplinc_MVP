'use client';

import * as React from 'react';
import Link from 'next/link';
import { AuthHeading } from '@/components/auth/AuthShell';
import { AuthSubmitButton } from '@/components/auth/AuthSubmitButton';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearError, register, selectAuth } from '@/store/slices/auth';
import { emitToast } from '@/utils/toastEvents';

const PRIVACY_POLICY_URL = 'https://naplinc.com/privacy-policy';
const PRIVACY_ERROR = 'Please agree to the Privacy Policy.';

type Errors = {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  privacy?: string;
};

export default function SignUpCard() {
  const dispatch = useAppDispatch();
  const { loading } = useAppSelector(selectAuth);
  const [errors, setErrors] = React.useState<Errors>({});
  const [privacyAccepted, setPrivacyAccepted] = React.useState(false);

  React.useEffect(() => {
    return () => {
      dispatch(clearError());
    };
  }, [dispatch]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? '');
    const fullName = value('fullName');
    const email = value('email');
    const password = value('password');
    const confirmPassword = value('confirmPassword');

    const next: Errors = {};
    if (!fullName.trim()) next.fullName = 'Please enter your name.';
    if (!/\S+@\S+\.\S+/.test(email)) next.email = 'Please enter a valid email address.';
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    if (!confirmPassword || confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    if (!privacyAccepted) next.privacy = PRIVACY_ERROR;
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    dispatch(register({ email, password, name: fullName }));
  };

  const requirePrivacy = () => {
    if (privacyAccepted) return true;
    setErrors((current) => ({ ...current, privacy: PRIVACY_ERROR }));
    emitToast('Please agree to the Privacy Policy before continuing.', 'warning');
    return false;
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <FieldGroup>
        <AuthHeading
          title="Create your account"
          description="Start creating LinkedIn content with Naplinc in minutes"
        />
        <Field data-invalid={!!errors.fullName}>
          <FieldLabel htmlFor="fullName">Full name</FieldLabel>
          <Input
            id="fullName"
            name="fullName"
            placeholder="Jane Doe"
            autoComplete="name"
            autoFocus
            required
            aria-invalid={!!errors.fullName}
          />
          <FieldError>{errors.fullName}</FieldError>
        </Field>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            aria-invalid={!!errors.email}
          />
          <FieldError>{errors.email}</FieldError>
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            aria-invalid={!!errors.password}
          />
          {errors.password ? (
            <FieldError>{errors.password}</FieldError>
          ) : (
            <FieldDescription>Must be at least 8 characters long.</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.confirmPassword}>
          <FieldLabel htmlFor="confirmPassword">Confirm password</FieldLabel>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            required
            aria-invalid={!!errors.confirmPassword}
          />
          <FieldError>{errors.confirmPassword}</FieldError>
        </Field>
        <Field orientation="horizontal" data-invalid={!!errors.privacy}>
          <Checkbox
            id="privacy"
            checked={privacyAccepted}
            aria-invalid={!!errors.privacy}
            onCheckedChange={(checked) => {
              setPrivacyAccepted(checked);
              if (checked) setErrors((current) => ({ ...current, privacy: undefined }));
            }}
          />
          <FieldContent>
            <FieldLabel htmlFor="privacy" className="block font-normal">
              I agree to the{' '}
              <a
                href={PRIVACY_POLICY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-4"
              >
                Privacy Policy
              </a>
            </FieldLabel>
            <FieldError>{errors.privacy}</FieldError>
          </FieldContent>
        </Field>
        <Field>
          <AuthSubmitButton loading={loading} loadingText="Creating account…">
            Create account
          </AuthSubmitButton>
        </Field>
        <SocialAuthButtons verb="Sign up" canContinue={requirePrivacy} />
        <FieldDescription className="text-center">
          Already have an account? <Link href="/signin">Sign in</Link>
        </FieldDescription>
      </FieldGroup>
    </form>
  );
}
