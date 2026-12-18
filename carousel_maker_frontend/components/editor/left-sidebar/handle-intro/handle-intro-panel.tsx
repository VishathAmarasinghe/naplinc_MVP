'use client';

import { useEffect } from 'react';
import { Building2, Circle, PanelBottom, PanelTop, Square, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { HandleIntroImageField } from '@/components/editor/left-sidebar/handle-intro/handle-intro-image-field';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import { SidebarSection } from '@/components/editor/left-sidebar/sidebar-section';
import type {
  HandleAvatarShape,
  HandleBrandType,
  HandleOrientation,
} from '@/lib/editor/slide-handle-intro';
import { useSlideHandleIntroStore } from '@/store/slide-handle-intro-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';

const BRAND_TYPE_OPTIONS = [
  { value: 'personal' as const, label: 'Personal', icon: User },
  { value: 'business' as const, label: 'Business', icon: Building2 },
];

const ORIENTATION_OPTIONS = [
  { value: 'top' as const, label: 'Top', icon: PanelTop },
  { value: 'bottom' as const, label: 'Bottom', icon: PanelBottom },
];

const AVATAR_SHAPE_OPTIONS = [
  { value: 'circle' as const, label: 'Circle', icon: Circle },
  { value: 'square' as const, label: 'Square', icon: Square },
];

export function HandleIntroPanel() {
  const hydrateFromStorage = useSlideHandleIntroStore((s) => s.hydrateFromStorage);
  const brandType = useSlideHandleIntroStore((s) => s.brandType);
  const personal = useSlideHandleIntroStore((s) => s.personal);
  const business = useSlideHandleIntroStore((s) => s.business);
  const headshotUrl = useSlideHandleIntroStore((s) => s.headshotUrl);
  const logoUrl = useSlideHandleIntroStore((s) => s.logoUrl);
  const setBrandType = useSlideHandleIntroStore((s) => s.setBrandType);
  const setPersonal = useSlideHandleIntroStore((s) => s.setPersonal);
  const setBusiness = useSlideHandleIntroStore((s) => s.setBusiness);
  const setHeadshotUrl = useSlideHandleIntroStore((s) => s.setHeadshotUrl);
  const setLogoUrl = useSlideHandleIntroStore((s) => s.setLogoUrl);

  useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  const activeConfig = brandType === 'personal' ? personal : business;

  return (
    <SidebarSection title="HANDLE INTRO" defaultOpen>
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">Brand type</p>
          <IconToggleRow
            options={BRAND_TYPE_OPTIONS}
            value={brandType}
            onChange={(value: HandleBrandType) => setBrandType(value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2.5">
          <div>
            <p className="text-xs font-medium text-foreground">Show on slides</p>
            <p className="text-[10px] text-muted-foreground">Toggle visibility in the carousel</p>
          </div>
          <Switch
            checked={activeConfig.enabled}
            onCheckedChange={(enabled) =>
              brandType === 'personal'
                ? setPersonal({ enabled })
                : setBusiness({ enabled })
            }
            aria-label="Show handle on slides"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2 text-xs">
          <Checkbox
            id="handle-intro-outro-only"
            checked={activeConfig.introOutroOnly}
            onCheckedChange={(checked) =>
              brandType === 'personal'
                ? setPersonal({ introOutroOnly: checked === true })
                : setBusiness({ introOutroOnly: checked === true })
            }
          />
          <span className="leading-snug text-foreground">
            Show only on intro and outro slides
          </span>
        </label>

        {brandType === 'personal' ? (
          <PersonalHandleFields
            personal={personal}
            headshotUrl={headshotUrl}
            onPersonalChange={setPersonal}
            onHeadshotChange={setHeadshotUrl}
          />
        ) : (
          <BusinessHandleFields
            business={business}
            logoUrl={logoUrl}
            onBusinessChange={setBusiness}
            onLogoChange={setLogoUrl}
          />
        )}
      </div>
    </SidebarSection>
  );
}

function PersonalHandleFields({
  personal,
  headshotUrl,
  onPersonalChange,
  onHeadshotChange,
}: {
  personal: ReturnType<typeof useSlideHandleIntroStore.getState>['personal'];
  headshotUrl: string | null;
  onPersonalChange: (patch: Partial<typeof personal>) => void;
  onHeadshotChange: (url: string | null) => void;
}) {
  const textColor = useSlideThemeStore((s) => s.textColor);
  const borderColorValue = personal.avatarBorderColor.trim() || textColor;
  const usesTextColorBorder = !personal.avatarBorderColor.trim();
  const previewBorderRadius =
    personal.avatarShape === 'circle' ? '9999px' : `${personal.avatarBorderRadius}px`;

  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <HandleIntroImageField
        label="Headshot"
        imageUrl={headshotUrl}
        onImageChange={onHeadshotChange}
        previewClassName="mx-auto h-20 w-20"
        previewStyle={{
          borderRadius: previewBorderRadius,
          border:
            personal.avatarBorderWidth > 0
              ? `${personal.avatarBorderWidth}px solid ${borderColorValue}`
              : undefined,
        }}
      />

      <Field label="Name">
        <Input
          value={personal.name}
          placeholder="Your name"
          onChange={(e) => onPersonalChange({ name: e.target.value })}
        />
      </Field>

      <Field label="Handle / title">
        <Input
          value={personal.handle}
          placeholder="Founder at your company"
          onChange={(e) => onPersonalChange({ handle: e.target.value })}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Avatar shape</p>
        <IconToggleRow
          options={AVATAR_SHAPE_OPTIONS}
          value={personal.avatarShape}
          onChange={(avatarShape: HandleAvatarShape) => onPersonalChange({ avatarShape })}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-medium text-muted-foreground">Border color</p>
          {usesTextColorBorder ? (
            <span className="text-[10px] text-muted-foreground">Using text color</span>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[10px] shadow-none"
              onClick={() => onPersonalChange({ avatarBorderColor: '' })}
            >
              Use text color
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="color"
            value={borderColorValue}
            onChange={(e) => onPersonalChange({ avatarBorderColor: e.target.value })}
            className="h-8 w-full cursor-pointer p-0"
            aria-label="Avatar border color"
          />
          <div className="space-y-1">
            <label className="text-[10px] text-muted-foreground">Border width</label>
            <Input
              type="number"
              min={0}
              max={12}
              value={personal.avatarBorderWidth}
              onChange={(e) =>
                onPersonalChange({ avatarBorderWidth: Number(e.target.value) })
              }
            />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span>Border radius</span>
          <span className="tabular-nums">
            {personal.avatarShape === 'circle' ? 'Circle' : `${personal.avatarBorderRadius}px`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={48}
          disabled={personal.avatarShape === 'circle'}
          value={personal.avatarShape === 'circle' ? 9999 : personal.avatarBorderRadius}
          onChange={(e) =>
            onPersonalChange({ avatarBorderRadius: Number(e.target.value) })
          }
          className="h-1.5 w-full accent-primary disabled:opacity-40"
        />
      </div>

      <div className="space-y-2 pt-1">
        <p className="text-[10px] font-medium text-muted-foreground">Orientation</p>
        <IconToggleRow
          options={ORIENTATION_OPTIONS}
          value={personal.orientation}
          onChange={(orientation: HandleOrientation) => onPersonalChange({ orientation })}
        />
      </div>
    </div>
  );
}

function BusinessHandleFields({
  business,
  logoUrl,
  onBusinessChange,
  onLogoChange,
}: {
  business: ReturnType<typeof useSlideHandleIntroStore.getState>['business'];
  logoUrl: string | null;
  onBusinessChange: (patch: Partial<typeof business>) => void;
  onLogoChange: (url: string | null) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <p className="text-[10px] text-muted-foreground">
        Business branding appears at the top of each slide.
      </p>

      <HandleIntroImageField
        label="Logo"
        imageUrl={logoUrl}
        onImageChange={onLogoChange}
        previewClassName="h-14"
        previewFit="contain"
      />

      <Field label="Website / URL / handle">
        <Input
          value={business.websiteUrl}
          placeholder="www.yourbrand.com"
          onChange={(e) => onBusinessChange({ websiteUrl: e.target.value })}
        />
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
