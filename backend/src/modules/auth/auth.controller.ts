import { Request, Response } from 'express';
import { authService } from './auth.service';
import { config } from '../../shared/config';
import { workspacesService } from '../workspaces/workspaces.service';

export class AuthController {
  async register(req: Request, res: Response) {
    try {
      const { email, password, name } = req.body;
      
      const existingUser = await authService.findUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ error: 'User already exists' });
      }

      const hashedPassword = await authService.hashPassword(password);
      const user = await authService.createUser({
        email,
        password: hashedPassword,
        name,
      });

      await workspacesService.createDefaultWorkspace(user.id, user.name, user.email);
      const sessionUser = await workspacesService.getMePayload(user.id);

      const token = authService.generateToken({ id: user.id, email: user.email });
      
      res.cookie('token', token, {
        httpOnly: true,
        secure: config.nodeEnv === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      res.status(201).json({
        user: sessionUser,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      
      const user = await authService.findUserByEmail(email);
      if (!user || !user.password) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const isMatch = await authService.comparePassword(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = authService.generateToken({ id: user.id, email: user.email });
      
      res.cookie('token', token, {
        httpOnly: true,
        secure: config.nodeEnv === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      const sessionUser = await workspacesService.getMePayload(user.id);
      res.json({ user: sessionUser });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  async logout(req: Request, res: Response) {
    res.clearCookie('token', { path: '/', sameSite: 'lax' });
    res.json({ message: 'Logged out successfully' });
  }

  async me(req: any, res: Response) {
    const sessionUser = await workspacesService.getMePayload(req.user.id);
    if (!sessionUser) {
      return res.status(401).json({ error: 'User not found' });
    }
    res.json({ user: sessionUser });
  }

  async forgotPassword(req: Request, res: Response) {
    try {
      const email = req.body?.email;
      if (!email || typeof email !== 'string') {
        return res.status(400).json({ error: 'Email is required' });
      }

      await authService.requestPasswordReset(email);

      res.json({
        message: 'If an account exists for that email, password reset instructions have been sent.',
      });
    } catch (error: any) {
      console.error('[Auth] forgotPassword', error);
      res.status(500).json({ error: error.message || 'Failed to send reset email' });
    }
  }

  async resetPassword(req: Request, res: Response) {
    try {
      const { token, password } = req.body ?? {};
      if (!token || typeof token !== 'string') {
        return res.status(400).json({ error: 'Reset token is required' });
      }
      if (!password || typeof password !== 'string') {
        return res.status(400).json({ error: 'Password is required' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }

      await authService.resetPasswordWithToken(token, password);
      res.json({ message: 'Password reset successful' });
    } catch (error: any) {
      const msg = error?.message || 'Password reset failed';
      const status = msg.includes('Invalid or expired') ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  }

  // Social Auth Handlers
  async socialCallback(req: any, res: Response) {
    const user = req.user;
    const token = authService.generateToken({ id: user.id, email: user.email });
    
    res.cookie('token', token, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.redirect(`${config.frontendUrl.replace(/\/$/, '')}/dashboard?login=success`);
  }
}

export const authController = new AuthController();
