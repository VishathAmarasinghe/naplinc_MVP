import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../../.env') });

const port = parseInt(process.env.PORT || '3001', 10);

/** Public origin for absolute URLs stored in the database (workspace images, etc.). */
const publicBaseUrl = (process.env.API_PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');

export const config = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  /** No trailing slash. Used when persisting uploaded file URLs to the database. */
  publicBaseUrl,
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  mail: {
    host: process.env.SMTP_HOST || 'localhost',
    port: parseInt(process.env.SMTP_PORT || '1025', 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'noreply@naplinc.com',
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'fallback_secret',
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackUrl: process.env.GOOGLE_CALLBACK_URL,
    },
    linkedin: {
      clientId: process.env.LINKEDIN_CLIENT_ID,
      clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
      callbackUrl: process.env.LINKEDIN_CALLBACK_URL,
      /** Redirect URI for workspace LinkedIn connections (3-legged OAuth), distinct from sign-in callback. */
      connectCallbackUrl:
        process.env.LINKEDIN_CONNECT_CALLBACK_URL ||
        `${publicBaseUrl}/api/workspaces/linkedin/oauth/callback`,
      /** Version header for `https://api.linkedin.com/rest/...` (e.g. identityMe). Must match your LinkedIn app product version. */
      restApiVersion: process.env.LINKEDIN_REST_API_VERSION || '202604',
      /**
       * Space-separated in env. LinkedIn does not accept `offline_access` on the v2 authorize URL (invalid_scope_error).
       * `r_profile_basicinfo` enables GET /rest/identityMe (headline, photo, name) on supported app products.
       */
      connectScopes: (() => {
        const raw = (
          process.env.LINKEDIN_CONNECT_SCOPES || 'openid profile email w_member_social r_profile_basicinfo'
        )
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .filter((s) => s.toLowerCase() !== 'offline_access');
        return raw.length > 0
          ? raw
          : ['openid', 'profile', 'email', 'w_member_social', 'r_profile_basicinfo'];
      })(),
    },
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },
};
