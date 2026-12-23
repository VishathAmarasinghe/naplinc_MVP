'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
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
import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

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
    [workspaceId, showSuccess, showError],
  );

  if (!workspaceId) {
    return (
      <div>
        <h6 className="text-lg tracking-tight font-semibold mb-1">Connected Accounts</h6>
        <p className="text-sm text-muted-foreground">
          Select an active workspace from the top bar, then return here to manage LinkedIn
          connections.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner className="size-8" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        actionLoading ? 'opacity-70' : 'opacity-100',
        actionLoading ? 'pointer-events-none' : 'pointer-events-auto',
      )}
    >
      <h6 className="text-lg tracking-tight font-semibold mb-1">Connected Accounts</h6>
      <p className="text-sm text-muted-foreground mb-6">
        Connect LinkedIn with OAuth (3-legged). Tokens are stored for this workspace so you can post
        on behalf of the member after you enable Share on LinkedIn and required scopes in the
        LinkedIn Developer Portal.
      </p>

      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col @md/section:flex-row items-stretch @md/section:items-center justify-between gap-3">
          <h6 className="text-base font-semibold">LinkedIn Personal Profiles</h6>
          <Button className="shrink-0" onClick={goPersonalOAuth}>
            <PlusIcon data-icon="inline-start" />
            Connect Profile
          </Button>
        </div>

        {personalAccounts.length > 0 ? (
          <div className="flex flex-col gap-3">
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
          </div>
        ) : (
          <EmptyState
            title="No Personal Profiles Connected"
            description="Use Connect Profile above to authorize with LinkedIn and link a personal profile to this workspace."
          />
        )}
      </div>

      <Separator className="my-6" />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col @md/section:flex-row items-stretch @md/section:items-center justify-between gap-3">
          <h6 className="text-base font-semibold">LinkedIn Company Pages</h6>
          <Button className="shrink-0" onClick={handleConnectPage}>
            <PlusIcon data-icon="inline-start" />
            Connect Page
          </Button>
        </div>

        {companyPages.length > 0 ? (
          <div className="flex flex-col gap-3">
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
          </div>
        ) : (
          <EmptyState
            title="No Company Pages Connected"
            description="Use Connect Page above when organization linking is available. That flow is not enabled yet."
          />
        )}
      </div>
    </div>
  );
}
