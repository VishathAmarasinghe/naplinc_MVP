import { Strategy as OAuth2Strategy } from 'passport-oauth2';
import type { StrategyOptions, VerifyFunction } from 'passport-oauth2';

const USERINFO_URL = 'https://api.linkedin.com/v2/userinfo';

type LinkedInOidcConstructorOptions = Pick<
  StrategyOptions,
  'clientID' | 'clientSecret' | 'callbackURL' | 'passReqToCallback'
>;

/**
 * Sign in with LinkedIn using OpenID Connect (current LinkedIn product).
 * Legacy scopes r_liteprofile and r_emailaddress are not authorized for new applications.
 */
export class LinkedInOidcStrategy extends OAuth2Strategy {
  constructor(options: LinkedInOidcConstructorOptions, verify: VerifyFunction) {
    super(
      {
        authorizationURL: 'https://www.linkedin.com/oauth/v2/authorization',
        tokenURL: 'https://www.linkedin.com/oauth/v2/accessToken',
        clientID: options.clientID,
        clientSecret: options.clientSecret,
        callbackURL: options.callbackURL,
        scope: ['openid', 'profile', 'email'],
        passReqToCallback: options.passReqToCallback,
      },
      verify
    );
    this.name = 'linkedin';
  }

  override userProfile(accessToken: string, done: (err?: unknown, profile?: any) => void): void {
    this._oauth2.useAuthorizationHeaderforGET(true);
    this._oauth2.get(USERINFO_URL, accessToken, (err, body) => {
      if (err) {
        return done(err instanceof Error ? err : new Error(String(err)));
      }
      if (body == null || typeof body !== 'string') {
        return done(new Error('Empty LinkedIn userinfo response'));
      }
      try {
        const json = JSON.parse(body) as {
          sub: string;
          name?: string;
          given_name?: string;
          family_name?: string;
          email?: string;
          picture?: string;
        };
        const displayName =
          json.name ||
          [json.given_name, json.family_name].filter(Boolean).join(' ').trim() ||
          undefined;
        done(null, {
          provider: 'linkedin',
          id: json.sub,
          displayName,
          name: {
            givenName: json.given_name,
            familyName: json.family_name,
          },
          emails: json.email ? [{ value: json.email }] : [],
          photos: json.picture ? [{ value: json.picture }] : [],
          _raw: body,
          _json: json,
        });
      } catch (e) {
        done(e instanceof Error ? e : new Error('Failed to parse LinkedIn userinfo'));
      }
    });
  }
}
