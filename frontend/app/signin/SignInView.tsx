'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { alpha, useTheme } from '@mui/material/styles';
import { AuthThemeToggle } from '@/components/auth/AuthThemeToggle';
import SignInCard from './components/SignInCard';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { getMe, selectAuth } from '@/store/slices/auth';

export default function SignInView() {
  const theme = useTheme();
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { isAuthenticated, authInitialized } = useAppSelector(selectAuth);

  useEffect(() => {
    dispatch(getMe());
  }, [dispatch]);

  useEffect(() => {
    if (authInitialized && isAuthenticated) {
      const from = searchParams.get('from');
      const target = from && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard';
      router.replace(target);
    }
  }, [authInitialized, isAuthenticated, router, searchParams]);

  const p = theme.palette.primary.main;
  const isDark = theme.palette.mode === 'dark';

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        position: 'relative',
        overflow: 'hidden',
        px: 2,
        py: 4,
        '&::before': {
          content: '""',
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 0,
          background: [
            `radial-gradient(ellipse 72% 52% at 50% 50%, ${alpha(p, isDark ? 0.28 : 0.18)} 0%, transparent 58%)`,
            `radial-gradient(ellipse 88% 58% at 50% -8%, ${alpha(p, isDark ? 0.2 : 0.12)} 0%, transparent 52%)`,
          ].join(', '),
        },
        '&::after': {
          content: '""',
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(100vw, 480px)',
          height: 'min(100vw, 480px)',
          pointerEvents: 'none',
          zIndex: 0,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${alpha(p, isDark ? 0.45 : 0.32)} 0%, ${alpha(p, 0.12)} 42%, transparent 68%)`,
          filter: 'blur(48px)',
        },
      }}
    >
      <AuthThemeToggle />
      <Stack
        sx={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          alignItems: 'center',
          filter: isDark
            ? `drop-shadow(0 0 48px ${alpha(p, 0.35)}) drop-shadow(0 0 96px ${alpha(p, 0.12)})`
            : `drop-shadow(0 0 40px ${alpha(p, 0.22)}) drop-shadow(0 0 80px ${alpha(p, 0.08)})`,
        }}
      >
        <SignInCard />
      </Stack>
    </Box>
  );
}
