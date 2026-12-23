import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AuthThemeToggle } from './AuthThemeToggle';
import { BrandPanel } from './BrandPanel';
import { NaplincLogo } from './NaplincLogo';

/** Page frame shared by sign in, sign up and reset password (shadcn login-04 layout). */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-background p-4 sm:p-6 md:p-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/2 h-88 w-[min(64rem,110%)] -translate-x-1/2 -translate-y-1/4 rounded-full bg-primary/12 blur-3xl" />
        <div className="absolute bottom-0 left-1/2 h-64 w-[min(48rem,90%)] -translate-x-1/2 translate-y-1/3 rounded-full bg-primary/8 blur-3xl" />
      </div>
      <AuthThemeToggle />
      <Card className="relative w-full max-w-sm p-0 md:max-w-4xl">
        <CardContent className="grid p-0 md:grid-cols-2">
          <div className="flex flex-col justify-center p-6 md:p-8">{children}</div>
          <BrandPanel />
        </CardContent>
      </Card>
    </main>
  );
}

export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <span className="mb-2 md:hidden">
        <NaplincLogo size={36} />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-balance text-muted-foreground">{description}</p>
    </div>
  );
}
