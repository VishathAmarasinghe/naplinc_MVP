'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import AddIcon from '@mui/icons-material/Add';
import { Box, Button, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import {
  linkedInOAuthStartUrl,
  linkedinConnectionsService,
  type LinkedInConnectionRow,
} from '@/services/linkedinConnectionsService';
import { useAppSelector } from '@/store/hooks';
import { selectAuth } from '@/store/slices/auth';
import { AccountCard } from './AccountCard';
import { EmptyState } from './EmptyState';

export function ConnectedAccounts() {
  const { user } = useAppSelector(selectAuth);
  const { showSuccess, showError } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const workspaceId = user?.activeWorkspaceId ?? '';

  const [loading, setLoading] = useState(true);
  const [personalAccounts, setPersonalAccounts] = useState<LinkedInConnectionRow[]>([]);
  const [companyPages, setCompanyPages] = useState<LinkedInConnectionRow[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  const clearOAuthQuery = useCallback(() => {
    router.replace(pathname);
  }, [router, pathname]);

  const load = useCallback(async () => {
    if (!workspaceId) {
      setPersonalAccounts([]);
      setCompanyPages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await linkedinConnectionsService.list(workspaceId);
      setPersonalAccounts(data.personal);
      setCompanyPages(data.organization);
    } catch (e: unknown) {
      showError(APIService.getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, showError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const connected = searchParams.get('linkedin_connected');
    const err = searchParams.get('linkedin_error');
    if (connected === '1') {
      showSuccess('LinkedIn account connected.');
      void load();
      clearOAuthQuery();
      return;
    }
    if (err) {
      let decoded = err;
      try {
        decoded = decodeURIComponent(err);
      } catch {
        decoded = err;
      }
      const readable =
        decoded === 'company_pages_not_supported_yet'
          ? 'Company page connections are not available yet.'
          : decoded === 'linkedin_not_configured'
            ? 'LinkedIn is not configured on the server.'
            : decoded === 'forbidden'
              ? 'You do not have permission to connect accounts for this workspace.'
              : decoded.replace(/\+/g, ' ');
      showError(readable);
      clearOAuthQuery();
    }
  }, [searchParams, showSuccess, showError, load, clearOAuthQuery]);

  const goPersonalOAuth = useCallback(() => {
    if (!workspaceId) return;
    window.location.assign(linkedInOAuthStartUrl(workspaceId, 'PERSONAL'));
  }, [workspaceId]);

  const handleConnectPage = useCallback(() => {
    showError('Company page connections are not available yet.');
  }, [showError]);

  const handleRemove = useCallback(
    async (id: string) => {
      if (!workspaceId) return;
      setActionLoading(true);
      try {
        const data = await linkedinConnectionsService.remove(workspaceId, id);
        setPersonalAccounts(data.personal);
        setCompanyPages(data.organization);
        showSuccess('Account removed.');
      } catch (e: unknown) {
        showError(APIService.getErrorMessage(e));
      } finally {
        setActionLoading(false);
      }
    },
    [workspaceId, showSuccess, showError]
  );

  if (!workspaceId) {
    return (
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Connected Accounts
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Select an active workspace from the top bar, then return here to manage LinkedIn connections.
        </Typography>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  return (
    <Box sx={{ opacity: actionLoading ? 0.7 : 1, pointerEvents: actionLoading ? 'none' : 'auto' }}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Connected Accounts
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Connect LinkedIn with OAuth (3-legged). Tokens are stored for this workspace so you can post on behalf of the
        member after you enable Share on LinkedIn and required scopes in the LinkedIn Developer Portal.
      </Typography>

      <Stack spacing={2} sx={{ mb: 3 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          justifyContent="space-between"
          gap={1.5}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            LinkedIn Personal Profiles
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={goPersonalOAuth} sx={{ flexShrink: 0 }}>
            Connect Profile
          </Button>
        </Stack>

        {personalAccounts.length > 0 ? (
          <Stack spacing={1.5}>
            {personalAccounts.map((acc) => (
              <AccountCard
                key={acc.id}
                name={acc.name}
                headline={acc.headline}
                avatarUrl={acc.avatarUrl || undefined}
                onRemove={() => void handleRemove(acc.id)}
                onReconnect={goPersonalOAuth}
              />
            ))}
          </Stack>
        ) : (
          <EmptyState
            title="No Personal Profiles Connected"
            description="Use Connect Profile above to authorize with LinkedIn and link a personal profile to this workspace."
          />
        )}
      </Stack>

      <Divider sx={{ my: 3 }} />

      <Stack spacing={2}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          justifyContent="space-between"
          gap={1.5}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            LinkedIn Company Pages
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleConnectPage} sx={{ flexShrink: 0 }}>
            Connect Page
          </Button>
        </Stack>

        {companyPages.length > 0 ? (
          <Stack spacing={1.5}>
            {companyPages.map((acc) => (
              <AccountCard
                key={acc.id}
                name={acc.name}
                headline={acc.headline}
                avatarUrl={acc.avatarUrl || undefined}
                onRemove={() => void handleRemove(acc.id)}
                onReconnect={() => {}}
              />
            ))}
          </Stack>
        ) : (
          <EmptyState
            title="No Company Pages Connected"
            description="Use Connect Page above when organization linking is available. That flow is not enabled yet."
          />
        )}
      </Stack>
    </Box>
  );
}
