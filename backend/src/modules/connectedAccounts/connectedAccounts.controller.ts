import type { Request, Response } from 'express';
import { config } from '../../shared/config';
import { workspacesService } from '../workspaces/workspaces.service';
import { connectedAccountsService } from './connectedAccounts.service';
import {
  buildLinkedInAuthorizeUrl,
  exchangeLinkedInAuthorizationCode,
  fetchLinkedInIdentityBasic,
  fetchLinkedInMemberHeadline,
  fetchLinkedInUserInfo,
  personUrnFromSub,
  signLinkedInOAuthState,
  verifyLinkedInOAuthState,
} from './linkedinOAuth.util';

function redirectToSettings(res: Response, query: Record<string, string>) {
  const base = `${config.frontendUrl.replace(/\/$/, '')}/settings/workspace/connected-accounts`;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    sp.set(k, v);
  }
  const q = sp.toString();
  res.redirect(q ? `${base}?${q}` : base);
}

export class ConnectedAccountsController {
  /** Starts LinkedIn 3-legged OAuth for a workspace (member must manage connections). */
  async startLinkedInOAuth(req: Request, res: Response) {
    try {
      const { workspaceId } = req.params;
      const kind = (req.query.kind as string | undefined)?.toUpperCase() || 'PERSONAL';
      if (kind !== 'PERSONAL') {
        return redirectToSettings(res, { linkedin_error: 'company_pages_not_supported_yet' });
      }
      if (!config.auth.linkedin.clientId || !config.auth.linkedin.connectCallbackUrl) {
        return redirectToSettings(res, { linkedin_error: 'linkedin_not_configured' });
      }
      const userId = (req as any).user.id as string;
      await workspacesService.assertWorkspaceAccess(userId, workspaceId, ['OWNER', 'ADMIN', 'CONTENT_MANAGER']);
      const state = signLinkedInOAuthState({
        userId,
        workspaceId,
        kind: 'PERSONAL',
        exp: Date.now() + 10 * 60 * 1000,
      });
      const url = buildLinkedInAuthorizeUrl(state);
      res.redirect(url);
    } catch (e: any) {
      const msg = e?.message === 'Forbidden' ? 'forbidden' : 'start_failed';
      redirectToSettings(res, { linkedin_error: msg });
    }
  }

  /** LinkedIn redirects here (public route; state is signed). */
  async linkedInOAuthCallback(req: Request, res: Response) {
    try {
      const err = req.query.error as string | undefined;
      if (err) {
        const desc = typeof req.query.error_description === 'string' ? req.query.error_description : err;
        return redirectToSettings(res, { linkedin_error: desc.slice(0, 500) });
      }
      const code = req.query.code as string | undefined;
      const state = req.query.state as string | undefined;
      if (!code || !state) {
        return redirectToSettings(res, { linkedin_error: 'missing_code_or_state' });
      }

      let payload: ReturnType<typeof verifyLinkedInOAuthState>;
      try {
        payload = verifyLinkedInOAuthState(state);
      } catch {
        return redirectToSettings(res, { linkedin_error: 'invalid_state' });
      }

      await workspacesService.assertWorkspaceAccess(payload.userId, payload.workspaceId, [
        'OWNER',
        'ADMIN',
        'CONTENT_MANAGER',
      ]);

      const tokenJson = await exchangeLinkedInAuthorizationCode(code);
      const accessToken = tokenJson.access_token;
      const [profile, identity, headlineLegacy] = await Promise.all([
        fetchLinkedInUserInfo(accessToken),
        fetchLinkedInIdentityBasic(accessToken),
        fetchLinkedInMemberHeadline(accessToken),
      ]);
      const displayName =
        identity?.displayName ||
        profile.name ||
        [profile.given_name, profile.family_name].filter(Boolean).join(' ').trim() ||
        null;
      const headline = identity?.headline ?? headlineLegacy;
      const avatarUrl = identity?.avatarUrl || profile.picture || null;
      const expiresAt =
        typeof tokenJson.expires_in === 'number'
          ? new Date(Date.now() + tokenJson.expires_in * 1000)
          : null;

      await connectedAccountsService.upsertPersonalConnection({
        workspaceId: payload.workspaceId,
        connectedByUserId: payload.userId,
        linkedinSub: profile.sub,
        personUrn: personUrnFromSub(profile.sub),
        displayName,
        headline,
        avatarUrl,
        accessToken,
        refreshToken: tokenJson.refresh_token ?? null,
        accessTokenExpiresAt: expiresAt,
      });

      return redirectToSettings(res, { linkedin_connected: '1' });
    } catch (e: any) {
      const message = (e?.message || 'callback_failed').toString().slice(0, 500);
      return redirectToSettings(res, { linkedin_error: message });
    }
  }

  async list(req: Request, res: Response) {
    try {
      const { workspaceId } = req.params;
      const userId = (req as any).user.id as string;
      const data = await connectedAccountsService.list(workspaceId, userId);
      res.json(data);
    } catch (e: any) {
      const status = e?.message === 'Forbidden' ? 403 : 400;
      res.status(status).json({ error: e.message || 'Failed to list connections' });
    }
  }

  async remove(req: Request, res: Response) {
    try {
      const { workspaceId, connectionId } = req.params;
      const userId = (req as any).user.id as string;
      await connectedAccountsService.deleteConnection(workspaceId, connectionId, userId);
      const data = await connectedAccountsService.list(workspaceId, userId);
      res.json(data);
    } catch (e: any) {
      const status =
        e?.message === 'Forbidden' ? 403 : e?.message === 'Connection not found' ? 404 : 400;
      res.status(status).json({ error: e.message || 'Failed to remove connection' });
    }
  }
}

export const connectedAccountsController = new ConnectedAccountsController();
