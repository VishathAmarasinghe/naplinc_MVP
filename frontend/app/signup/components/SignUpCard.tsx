'use client';

import * as React from 'react';
import NextLink from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MuiCard from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import FormLabel from '@mui/material/FormLabel';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Link from '@mui/material/Link';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { styled } from '@mui/material/styles';
import { NaplincLogo } from '@/components/auth/NaplincLogo';
import { GoogleIcon, LinkedInIcon } from '@/components/auth/SocialIcons';

import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { register, clearError, selectAuth } from '@/store/slices/auth';
import { useRouter } from 'next/navigation';
import { emitToast } from '@/utils/toastEvents';

const PRIVACY_POLICY_URL = 'https://naplinc.com/privacy-policy';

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

export default function SignUpCard() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { loading, isAuthenticated } = useAppSelector(selectAuth);

  const [nameError, setNameError] = React.useState(false);
  const [nameErrorMessage, setNameErrorMessage] = React.useState('');
  const [emailError, setEmailError] = React.useState(false);
  const [emailErrorMessage, setEmailErrorMessage] = React.useState('');
  const [passwordError, setPasswordError] = React.useState(false);
  const [passwordErrorMessage, setPasswordErrorMessage] = React.useState('');
  const [confirmError, setConfirmError] = React.useState(false);
  const [confirmErrorMessage, setConfirmErrorMessage] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [privacyAccepted, setPrivacyAccepted] = React.useState(false);
  const [privacyError, setPrivacyError] = React.useState('');

  React.useEffect(() => {
    if (isAuthenticated) {
      router.push('/dashboard');
    }
    return () => {
      dispatch(clearError());
    };
  }, [isAuthenticated, router, dispatch]);

  const validateInputs = () => {
    const name = document.getElementById('fullName') as HTMLInputElement | null;
    const email = document.getElementById('email') as HTMLInputElement | null;
    const password = document.getElementById('password') as HTMLInputElement | null;
    const confirm = document.getElementById('confirmPassword') as HTMLInputElement | null;
    let isValid = true;

    if (!name?.value?.trim()) {
      setNameError(true);
      setNameErrorMessage('Please enter your name.');
      isValid = false;
    } else {
      setNameError(false);
      setNameErrorMessage('');
    }

    if (!email?.value || !/\S+@\S+\.\S+/.test(email.value)) {
      setEmailError(true);
      setEmailErrorMessage('Please enter a valid email address.');
      isValid = false;
    } else {
      setEmailError(false);
      setEmailErrorMessage('');
    }

    if (!password?.value || password.value.length < 8) {
      setPasswordError(true);
      setPasswordErrorMessage('Use at least 8 characters.');
      isValid = false;
    } else {
      setPasswordError(false);
      setPasswordErrorMessage('');
    }

    if (!confirm?.value || confirm.value !== password?.value) {
      setConfirmError(true);
      setConfirmErrorMessage('Passwords do not match.');
      isValid = false;
    } else {
      setConfirmError(false);
      setConfirmErrorMessage('');
    }

    if (!privacyAccepted) {
      setPrivacyError('Please Agree To The Privacy Policy.');
      isValid = false;
    } else {
      setPrivacyError('');
    }

    return isValid;
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateInputs()) return;
    
    const data = new FormData(event.currentTarget);
    const email = data.get('email') as string;
    const password = data.get('password') as string;
    const fullName = data.get('fullName') as string;

    dispatch(register({ email, password, name: fullName }));
  };

  const handleSocialLogin = (provider: 'google' | 'linkedin') => {
    if (!privacyAccepted) {
      setPrivacyError('Please Agree To The Privacy Policy.');
      emitToast('Please Agree To The Privacy Policy Before Continuing.', 'warning');
      return;
    }
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'}/auth/${provider}`;
  };

  return (
    <Card variant="outlined" sx={{zIndex: 100}}>
      <Box sx={{ display: { xs: 'flex', md: 'none' }, justifyContent: 'center', mb: 1 }}>
        <NaplincLogo size={44} />
      </Box>
      <Typography
        component="h1"
        variant="h4"
        sx={{ width: '100%', fontSize: 'clamp(1.75rem, 8vw, 2.15rem)', fontWeight: 700 }}
      >
        Create Account
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Start creating LinkedIn content with Naplinc in minutes.
      </Typography>
      <Box
        component="form"
        onSubmit={handleSubmit}
        noValidate
        sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 2 }}
      >
        <FormControl>
          <FormLabel htmlFor="fullName">Full name</FormLabel>
          <TextField
            error={nameError}
            helperText={nameErrorMessage}
            id="fullName"
            name="fullName"
            type="text"
            placeholder="Jane Doe"
            autoComplete="name"
            autoFocus
            required
            fullWidth
            variant="outlined"
            color={nameError ? 'error' : 'primary'}
          />
        </FormControl>
        <FormControl>
          <FormLabel htmlFor="email">Email</FormLabel>
          <TextField
            error={emailError}
            helperText={emailErrorMessage}
            id="email"
            type="email"
            name="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            fullWidth
            variant="outlined"
            color={emailError ? 'error' : 'primary'}
          />
        </FormControl>
        <FormControl>
          <FormLabel htmlFor="password">Password</FormLabel>
          <TextField
            error={passwordError}
            helperText={passwordErrorMessage}
            name="password"
            placeholder="••••••••"
            type={showPassword ? 'text' : 'password'}
            id="password"
            autoComplete="new-password"
            required
            fullWidth
            variant="outlined"
            color={passwordError ? 'error' : 'primary'}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    onMouseDown={(e) => e.preventDefault()}
                    edge="end"
                    size="small"
                  >
                    {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
        </FormControl>
        <FormControl>
          <FormLabel htmlFor="confirmPassword">Confirm password</FormLabel>
          <TextField
            error={confirmError}
            helperText={confirmErrorMessage}
            name="confirmPassword"
            placeholder="••••••••"
            type={showConfirmPassword ? 'text' : 'password'}
            id="confirmPassword"
            autoComplete="new-password"
            required
            fullWidth
            variant="outlined"
            color={confirmError ? 'error' : 'primary'}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    onMouseDown={(e) => e.preventDefault()}
                    edge="end"
                    size="small"
                  >
                    {showConfirmPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
        </FormControl>
        <FormControl required error={Boolean(privacyError)} variant="standard" sx={{ width: '100%' }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={privacyAccepted}
                onChange={(e) => {
                  setPrivacyAccepted(e.target.checked);
                  if (e.target.checked) setPrivacyError('');
                }}
                color="primary"
              />
            }
            label={
              <Typography variant="body2" component="span" color="text.secondary">
                I agree to the{' '}
                <Link
                  href={PRIVACY_POLICY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  underline="hover"
                  onClick={(e) => e.stopPropagation()}
                >
                  Privacy Policy
                </Link>
                .
              </Typography>
            }
          />
          {privacyError ? <FormHelperText>{privacyError}</FormHelperText> : null}
        </FormControl>
        <Button 
          type="submit" 
          fullWidth 
          variant="contained" 
          size="large"
          disabled={loading}
        >
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
        <Typography sx={{ textAlign: 'center' }}>
          Already have an account?{' '}
          <Link component={NextLink} href="/signin" variant="body2" fontWeight={600}>
            Sign in
          </Link>
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
        <Button
          fullWidth
          variant="outlined"
          type="button"
          onClick={() => handleSocialLogin('google')}
          startIcon={<GoogleIcon />}
        >
          Sign up with Google
        </Button>
        <Button
          fullWidth
          variant="outlined"
          type="button"
          onClick={() => handleSocialLogin('linkedin')}
          startIcon={<LinkedInIcon />}
        >
          Sign up with LinkedIn
        </Button>
      </Box>
    </Card>
  );
}
