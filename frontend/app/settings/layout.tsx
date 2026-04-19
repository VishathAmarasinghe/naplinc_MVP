'use client';

import LayoutWrapper from '../layout-wrapper';
import { SettingsLayoutContent } from '@/components/settings/SettingsLayoutContent';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <LayoutWrapper>
      <SettingsLayoutContent>{children}</SettingsLayoutContent>
    </LayoutWrapper>
  );
}
