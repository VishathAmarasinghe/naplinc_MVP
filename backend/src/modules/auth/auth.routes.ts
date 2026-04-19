import { Router } from 'express';
import passport from 'passport';
import { authController } from './auth.controller';
import { authenticate } from './auth.middleware';

const router = Router();

// Local Auth
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);

// Social Auth Initiation
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get('/linkedin', passport.authenticate('linkedin', { scope: ['openid', 'profile', 'email'] }));

// Social Auth Callbacks
router.get('/google/callback', passport.authenticate('google', { session: false }), authController.socialCallback);
router.get('/linkedin/callback', passport.authenticate('linkedin', { session: false }), authController.socialCallback);

router.post('/forgot-password', (req, res) => authController.forgotPassword(req, res));
router.post('/reset-password', (req, res) => authController.resetPassword(req, res));

export default router;
