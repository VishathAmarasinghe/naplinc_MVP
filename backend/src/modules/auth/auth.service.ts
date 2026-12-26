import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../../shared/config';
import prisma from '../../shared/database/prisma';
import { sendMail } from '../../shared/mail';
import { sha256 } from '../../shared/security/secrets';
import { workspacesService } from '../workspaces/workspaces.service';

export class AuthService {
  private readonly jwtSecret = config.auth.jwtSecret;

  async hashPassword(password: string): Promise<string> {
    return await bcrypt.hash(password, 10);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return await bcrypt.compare(password, hash);
  }

  generateToken(payload: any): string {
    return jwt.sign(payload, this.jwtSecret, { expiresIn: '7d' });
  }

  verifyToken(token: string): any {
    try {
      return jwt.verify(token, this.jwtSecret);
    } catch (error) {
      return null;
    }
  }

  async findUserByEmail(email: string) {
    return await prisma.user.findUnique({ where: { email } });
  }

  async createUser(data: any) {
    return await prisma.user.create({ data });
  }

  async findOrCreateSocialUser(profile: any, type: 'google' | 'linkedin') {
    const socialId = profile.id;
    const rawEmail = profile.emails?.[0]?.value;
    // LinkedIn OIDC: email may be omitted from userinfo even when the email scope is granted.
    const email =
      rawEmail ||
      (type === 'linkedin' && socialId ? `linkedin_${socialId}@oauth.placeholder` : undefined);

    const imageUrl = profile.photos?.[0]?.value || null;
    const displayName =
      profile.displayName ||
      [profile.name?.givenName, profile.name?.familyName].filter(Boolean).join(' ').trim() ||
      null;

    const linkKey = type === 'google' ? 'googleId' : 'linkedinId';

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ email: email }, { [linkKey]: socialId }],
      },
    });

    let created = false;
    if (!user) {
      created = true;
      user = await prisma.user.create({
        data: {
          email,
          name: displayName ?? undefined,
          imageUrl: imageUrl ?? undefined,
          [linkKey]: socialId,
        },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          [linkKey]: socialId,
          ...(imageUrl ? { imageUrl } : {}),
          ...(displayName ? { name: displayName } : {}),
        },
      });
    }

    if (created) {
      await workspacesService.createDefaultWorkspace(user.id, user.name, user.email);
    }

    return user;
  }

  /**
   * If a local-password user exists, stores a reset token and sends Mailpit / SMTP email with link.
   * No-ops when no matching account (caller still responds with generic success for privacy).
   */
  async requestPasswordReset(rawEmail: string): Promise<void> {
    const email = rawEmail.trim();
    if (!email) return;

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        password: { not: null },
      },
    });

    if (!user) return;

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: sha256(token),
        resetTokenExpires: expires,
      },
    });

    const resetUrl = `${config.frontendUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;

    await sendMail(
      user.email,
      'Reset your Naplinc password',
      `<p>You asked to reset your Naplinc password.</p>
       <p><a href="${resetUrl}">Choose a new password</a> (this link expires in one hour).</p>
       <p>If you did not request this, you can ignore this email.</p>`
    );
  }

  async resetPasswordWithToken(token: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findFirst({
      where: {
        resetToken: sha256(token),
        resetTokenExpires: { gt: new Date() },
      },
    });

    if (!user) {
      throw new Error('Invalid or expired reset link');
    }

    const hashedPassword = await this.hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpires: null,
      },
    });
  }
}

export const authService = new AuthService();
