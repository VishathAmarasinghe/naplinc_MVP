import { redirect } from 'next/navigation';
import {
  DEFAULT_SETTINGS_PATH,
  getSettingsNavMeta,
  SETTINGS_BASE_PATH,
} from '@/components/settings/settingsNavConfig';
import { ConnectedAccounts } from '@/components/settings/connectedAccounts/ConnectedAccounts';

type PageProps = {
  params: Promise<{ segments?: string[] }>;
};

export default async function SettingsSegmentPage({ params }: PageProps) {
  const { segments } = await params;

  if (!segments?.length) {
    redirect(DEFAULT_SETTINGS_PATH);
  }

  const relativePath = segments.join('/');
  const fullPath = `${SETTINGS_BASE_PATH}/${relativePath}`;
  const meta = getSettingsNavMeta(fullPath);
  const label = meta?.currentLabel ?? relativePath;

  // Route specific components
  if (relativePath === 'workspace/connected-accounts') {
    return <ConnectedAccounts />;
  }

  return <p>{label}</p>;
}
