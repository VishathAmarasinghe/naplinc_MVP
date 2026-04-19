'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MuiCard from '@mui/material/Card';
import FormLabel from '@mui/material/FormLabel';
import FormControl from '@mui/material/FormControl';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import { styled, alpha, useTheme } from '@mui/material/styles';
import { NaplincLogo } from '@/components/auth/NaplincLogo';
import authService from '@/services/authService';
import { APIService } from '@/services/api';
import { emitToast } from '@/utils/toastEvents';

const Card = styled(MuiCard)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignSelf: 'center',
  width: '100%',
  padding: theme.spacing(4),
  gap: theme.spacing(2),
  boxShadow:
    theme.palette.mode === 'dark'
      ? 'hsla(220, 30%, 5%, 0.5) 0px 5px 15px 0px, hsla(220, 25%, 10%, 0.08) 0px 15px 35px -5px'
      : 'hsla(220, 30%, 5%, 0.05) 0px 5px 15px 0px, hsla(220, 25%, 10%, 0.05) 0px 15px 35px -5px',
  [theme.breakpoints.up('sm')]: {
    width: 450,
  },
}));

export default function ResetPasswordView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const p = theme.palette.primary.main;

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
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <Alert severity="error">Invalid or missing reset token.</Alert>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        px: 2,
        '&::before': {
          content: '""',
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 50% 50%, ${alpha(p, isDark ? 0.15 : 0.08)} 0%, transparent 70%)`,
        },
      }}
    >
      <Stack spacing={4} sx={{ width: '100%', maxWidth: 450, zIndex: 1 }}>
        <Card variant="outlined">
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
            <NaplincLogo size={40} />
          </Box>
          <Typography variant="h4" fontWeight={700} textAlign="center">
            New Password
          </Typography>
          <Typography color="text.secondary" textAlign="center" sx={{ mb: 2 }}>
            Please enter your new password below.
          </Typography>

          {success && (
            <Typography color="success.main" textAlign="center" fontWeight={500}>
              Redirecting to sign in...
            </Typography>
          )}

          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <FormControl>
              <FormLabel htmlFor="password">New Password</FormLabel>
              <TextField
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                fullWidth
                disabled={loading || success}
              />
            </FormControl>
            <FormControl>
              <FormLabel htmlFor="confirmPassword">Confirm New Password</FormLabel>
              <TextField
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                fullWidth
                disabled={loading || success}
              />
            </FormControl>
            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={loading || success}
            >
              {loading ? 'Resetting...' : 'Reset Password'}
            </Button>
          </Box>
        </Card>
      </Stack>
    </Box>
  );
}
