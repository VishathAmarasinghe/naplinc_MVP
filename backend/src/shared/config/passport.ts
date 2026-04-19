import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { config } from './index';
import { LinkedInOidcStrategy } from './linkedinOidc.strategy';
import { authService } from '../../modules/auth/auth.service';

export const configurePassport = () => {
  // Google Strategy
  if (config.auth.google.clientId && config.auth.google.clientSecret) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: config.auth.google.clientId,
          clientSecret: config.auth.google.clientSecret,
          callbackURL: config.auth.google.callbackUrl!,
        },
        async (accessToken, refreshToken, profile, done) => {
          try {
            const user = await authService.findOrCreateSocialUser(profile, 'google');
            return done(null, user);
          } catch (error) {
            return done(error as Error, undefined);
          }
        }
      )
    );
  }

  // LinkedIn OpenID Connect (replaces deprecated r_liteprofile / r_emailaddress)
  if (config.auth.linkedin.clientId && config.auth.linkedin.clientSecret) {
    passport.use(
      new LinkedInOidcStrategy(
        {
          clientID: config.auth.linkedin.clientId,
          clientSecret: config.auth.linkedin.clientSecret,
          callbackURL: config.auth.linkedin.callbackUrl!,
        },
        async (accessToken: string, refreshToken: string, profile: any, done: any) => {
          try {
            const user = await authService.findOrCreateSocialUser(profile, 'linkedin');
            return done(null, user);
          } catch (error) {
            return done(error as Error, undefined);
          }
        }
      )
    );
  }

  passport.serializeUser((user: any, done) => {
    done(null, user.id);
  });

  passport.deserializeUser((id, done) => {
    // We are using JWT with session: false, but Passport requires these stubs
    done(null, { id });
  });
};
