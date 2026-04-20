import crypto from 'crypto';
import { config } from '../../shared/config';

export type LinkedInOAuthStatePayload = {
  userId: string;
  workspaceId: string;
  kind: 'PERSONAL';
  exp: number;
};

export function signLinkedInOAuthState(payload: LinkedInOAuthStatePayload): string {
  const json = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', config.auth.jwtSecret).update(json).digest('hex');
  return Buffer.from(JSON.stringify({ j: json, s: sig }), 'utf8').toString('base64url');
}

export function verifyLinkedInOAuthState(state: string): LinkedInOAuthStatePayload {
  let parsed: { j: string; s: string };
  try {
    parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid state');
  }
  const expected = crypto.createHmac('sha256', config.auth.jwtSecret).update(parsed.j).digest('hex');
  if (expected !== parsed.s) {
    throw new Error('Invalid state signature');
  }
  const payload = JSON.parse(parsed.j) as LinkedInOAuthStatePayload;
  if (typeof payload.exp !== 'number' || payload.exp < Date.now()) {
    throw new Error('State expired');
  }
  if (!payload.userId || !payload.workspaceId || payload.kind !== 'PERSONAL') {
    throw new Error('Invalid state payload');
  }
  return payload;
}

export function buildLinkedInAuthorizeUrl(state: string): string {
  const clientId = config.auth.linkedin.clientId;
  const redirectUri = config.auth.linkedin.connectCallbackUrl;
  if (!clientId || !redirectUri) {
    throw new Error('LinkedIn OAuth is not configured');
  }
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    scope: config.auth.linkedin.connectScopes.join(' '),
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
}

export async function exchangeLinkedInAuthorizationCode(code: string): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}> {
  const clientId = config.auth.linkedin.clientId;
  const clientSecret = config.auth.linkedin.clientSecret;
  const redirectUri = config.auth.linkedin.connectCallbackUrl;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('LinkedIn OAuth is not configured');
  }
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`Token exchange failed: ${res.status} ${raw}`);
  }
  return JSON.parse(raw) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
}

export async function fetchLinkedInUserInfo(accessToken: string): Promise<{
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  picture?: string;
}> {
  const res = await fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`LinkedIn userinfo failed: ${res.status} ${t}`);
  }
  return res.json() as Promise<{
    sub: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    email?: string;
    picture?: string;
  }>;
}

function headlineFromMePayload(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  if (typeof o.localizedHeadline === 'string') {
    const t = o.localizedHeadline.trim();
    return t.length > 0 ? t : null;
  }
  if (typeof o.headline === 'string') {
    const t = o.headline.trim();
    return t.length > 0 ? t : null;
  }
  const headline = o.headline;
  if (headline && typeof headline === 'object') {
    const h = headline as Record<string, unknown>;
    const localized = h.localized;
    if (localized && typeof localized === 'object') {
      for (const v of Object.values(localized as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) return v.trim();
      }
    }
  }
  return null;
}

function firstNonEmptyString(...vals: unknown[]): string | null {
  for (const v of vals) {
    if (typeof v === 'string') {
      const t = v.trim();
      if (t) return t;
    }
  }
  return null;
}

/** LinkedIn multi-locale or plain string fields. */
function localizedOrStringField(v: unknown): string | null {
  if (typeof v === 'string') {
    const t = v.trim();
    return t || null;
  }
  if (v && typeof v === 'object') {
    const loc = (v as Record<string, unknown>).localized;
    if (loc && typeof loc === 'object') {
      for (const x of Object.values(loc as Record<string, unknown>)) {
        if (typeof x === 'string' && x.trim()) return x.trim();
      }
    }
  }
  return null;
}

function displayImageIdentifierUrl(profilePicture: unknown): string | null {
  if (!profilePicture || typeof profilePicture !== 'object') return null;
  const root = profilePicture as Record<string, unknown>;
  const dig = root['displayImage~'];
  if (!dig || typeof dig !== 'object') return null;
  const elements = (dig as Record<string, unknown>).elements;
  if (!Array.isArray(elements)) return null;
  for (const el of elements) {
    if (!el || typeof el !== 'object') continue;
    const ids = (el as Record<string, unknown>).identifiers;
    if (!Array.isArray(ids)) continue;
    for (const id of ids) {
      if (!id || typeof id !== 'object') continue;
      const url = (id as Record<string, unknown>).identifier;
      if (typeof url === 'string' && url.startsWith('http')) return url;
    }
  }
  return null;
}

function avatarFromIdentityBody(o: Record<string, unknown>): string | null {
  return (
    firstNonEmptyString(
      o.profilePictureUrl,
      o.profilePictureDisplayImage,
      typeof o.photoUrl === 'string' ? o.photoUrl : undefined,
    ) ||
    displayImageIdentifierUrl(o.profilePicture) ||
    displayImageIdentifierUrl(o.photo) ||
    null
  );
}

function displayNameFromIdentityBody(o: Record<string, unknown>): string | null {
  const full = firstNonEmptyString(o.fullName, o.name, o.displayName);
  if (full) return full;
  const first = localizedOrStringField(o.localizedFirstName) || localizedOrStringField(o.firstName);
  const last = localizedOrStringField(o.localizedLastName) || localizedOrStringField(o.lastName);
  if (first || last) return [first, last].filter(Boolean).join(' ').trim() || null;
  return null;
}

export type LinkedInIdentityBasic = {
  headline: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

/**
 * Basic profile from REST `identityMe` (scope `r_profile_basicinfo`, LinkedIn-Version header).
 * Returns null if the app lacks access or the endpoint is unavailable.
 */
export async function fetchLinkedInIdentityBasic(accessToken: string): Promise<LinkedInIdentityBasic | null> {
  const version = config.auth.linkedin.restApiVersion;
  const res = await fetch('https://api.linkedin.com/rest/identityMe', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'LinkedIn-Version': version,
    },
  });
  if (!res.ok) {
    return null;
  }
  try {
    const json = (await res.json()) as unknown;
    if (!json || typeof json !== 'object') return null;
    const o = json as Record<string, unknown>;
    const layers: Record<string, unknown>[] = [o];
    for (const k of ['basicProfile', 'profile', 'identity', 'member']) {
      const c = o[k];
      if (c && typeof c === 'object') layers.push(c as Record<string, unknown>);
    }
    const headline =
      layers.map((layer) => headlineFromMePayload(layer)).find((h): h is string => Boolean(h)) ?? null;
    const displayName =
      layers.map((layer) => displayNameFromIdentityBody(layer)).find((n): n is string => Boolean(n)) ?? null;
    const avatarUrl =
      layers.map((layer) => avatarFromIdentityBody(layer)).find((u): u is string => Boolean(u)) ?? null;
    if (!headline && !displayName && !avatarUrl) return null;
    return { headline, displayName, avatarUrl };
  } catch {
    return null;
  }
}

/**
 * OpenID userinfo does not include the profile headline. Best-effort fetch from REST `/v2/me`.
 * Returns null if LinkedIn denies the field (403), the app lacks Profile API access, or the member has no headline.
 */
export async function fetchLinkedInMemberHeadline(accessToken: string): Promise<string | null> {
  const projection = encodeURIComponent('(id,localizedHeadline)');
  const url = `https://api.linkedin.com/v2/me?projection=${projection}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Restli-Protocol-Version': '2.0.0',
    },
  });
  if (!res.ok) {
    return null;
  }
  try {
    const json = (await res.json()) as unknown;
    return headlineFromMePayload(json);
  } catch {
    return null;
  }
}

export function personUrnFromSub(sub: string): string {
  if (sub.startsWith('urn:li:person:')) {
    return sub;
  }
  return `urn:li:person:${sub}`;
}
