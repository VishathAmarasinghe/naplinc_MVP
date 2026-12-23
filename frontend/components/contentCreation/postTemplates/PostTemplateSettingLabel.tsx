'use client';

/** Same label style as `TextPostGenerationView` SettingLabel. */
export function PostTemplateSettingLabel({ children }: { children: React.ReactNode }) {
  return <h6 className="text-sm font-medium text-muted-foreground mb-2.5 text-left">{children}</h6>;
}
