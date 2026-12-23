import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { resolvePostLoginTarget } from '@/lib/postLoginRedirect';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { getMe, selectAuth } from '@/store/slices/auth';

/** Checks the session on load and leaves the auth pages once the user is signed in. */
export function useRedirectWhenSignedIn() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, authInitialized } = useAppSelector(selectAuth);

  useEffect(() => {
    dispatch(getMe());
  }, [dispatch]);

  useEffect(() => {
    if (authInitialized && isAuthenticated) {
      router.replace(resolvePostLoginTarget(searchParams));
    }
  }, [authInitialized, isAuthenticated, router, searchParams]);
}
