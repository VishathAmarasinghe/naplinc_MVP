'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { alpha, useTheme } from '@mui/material/styles';
import { AuthThemeToggle } from '@/components/auth/AuthThemeToggle';
import Content from './components/Content';
import SignUpCard from './components/SignUpCard';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { getMe, selectAuth } from '@/store/slices/auth';
import { resolvePostLoginTarget } from '@/lib/postLoginRedirect';

export default function SignUpView() {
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
      const target = resolvePostLoginTarget(searchParams);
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
        bgcolor: 'background.default',
        position: 'relative',
        overflow: 'hidden',
        
      }}
    >
      <AuthThemeToggle />
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        sx={{
          position: 'relative',
          zIndex: 1,
          minHeight: '100vh',
          alignItems: { xs: 'center', md: 'stretch' },
          justifyContent: { xs: 'center', md: 'flex-start' },
          px: { xs: 2, md: 0 },
          py: { xs: 4, md: 0 },
        }}
      >
        {/* Marketing column: tablet/desktop only */}
        <Stack direction="row" sx={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 0, md: 2 },
          py: { xs: 0, md: 6 },
        }}
        >
          <Stack
          sx={{
            display: { xs: 'none', md: 'flex' },
            // flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            px: { md: 6 },
            py: { md: 6 },
          }}
        >
          <Content />
        </Stack>
          <Stack
            sx={{
              flex: 1,
              alignItems: 'center',
              width: '100%',
              maxWidth: 500,
              filter: isDark
                ? `drop-shadow(0 0 48px ${alpha(p, 0.35)}) drop-shadow(0 0 96px ${alpha(p, 0.12)})`
                : `drop-shadow(0 0 40px ${alpha(p, 0.22)}) drop-shadow(0 0 80px ${alpha(p, 0.08)})`,
            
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
          zIndex: -100,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${alpha(p, isDark ? 0.45 : 0.32)} 0%, ${alpha(p, 0.12)} 42%, transparent 68%)`,
          filter: 'blur(48px)',
        },
              }}
          >
            <SignUpCard />
          </Stack>
        </Stack>
      </Stack>
    </Box>
  );
}
