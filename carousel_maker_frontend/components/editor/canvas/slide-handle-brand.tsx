'use client';

import { cn } from '@/lib/utils';
import type { HandleBrandType, SlideHandleIntroState } from '@/lib/editor/slide-handle-intro';
import {
  hasBusinessHandleContent,
  hasPersonalHandleContent,
} from '@/lib/editor/handle-intro-visibility';
import {
  getHandleIntroSizes,
  HANDLE_NAME_FONT_WEIGHT,
  resolveHandleAvatarBorderColor,
  resolveHandleAvatarBorderRadius,
  resolveHandleAvatarBorderWidth,
} from '@/lib/editor/handle-intro-typography';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';

interface SlideHandleBrandProps {
  brandType: HandleBrandType;
  state: SlideHandleIntroState;
  headshotUrl: string | null;
  logoUrl: string | null;
  scale: number;
  bodyPt: number;
  renderWidth: number;
  textColor: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  /** When false, only name/handle render (e.g. headshot intro already has a profile image). */
  showAvatar?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function SlideHandleBrand({
  brandType,
  state,
  headshotUrl,
  logoUrl,
  scale,
  bodyPt,
  renderWidth,
  textColor,
  bodyFontFamily,
  bodyFontWeight,
  showAvatar = true,
  className,
  style,
}: SlideHandleBrandProps) {
  const sizes = getHandleIntroSizes({ bodyPt, scale, renderWidth });
  const gap = Math.max(8, 10 * scale);

  if (brandType === 'personal') {
    const { personal } = state;
    if (!hasPersonalHandleContent(personal, showAvatar ? headshotUrl : null)) return null;

    const avatarBorderColor = resolveHandleAvatarBorderColor(personal, textColor);
    const avatarBorderWidth = resolveHandleAvatarBorderWidth(personal, scale);
    const avatarBorderRadius = resolveHandleAvatarBorderRadius(personal, scale);
    const avatarFrameStyle = {
      width: sizes.avatarSize,
      height: sizes.avatarSize,
      border:
        avatarBorderWidth > 0
          ? `${avatarBorderWidth}px solid ${avatarBorderColor}`
          : 'none',
      borderRadius: avatarBorderRadius,
    };

    return (
      <div
        className={cn('flex w-full min-w-0 items-center', className)}
        style={{ gap, ...style }}
      >
        {showAvatar ? (
          headshotUrl ? (
            <span className="shrink-0 overflow-hidden" style={avatarFrameStyle}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={headshotUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            </span>
          ) : (
            <span
              className="shrink-0 opacity-30"
              style={{
                ...avatarFrameStyle,
                backgroundColor: `${avatarBorderColor}33`,
              }}
              aria-hidden
            />
          )
        ) : null}
        <div className="min-w-0 text-left">
          {personal.name.trim() ? (
            <p
              className="truncate font-bold leading-tight"
              style={{
                fontSize: sizes.nameFontSize,
                fontFamily: fontFamilyStyle(bodyFontFamily),
                fontWeight: HANDLE_NAME_FONT_WEIGHT,
                color: textColor,
              }}
            >
              {personal.name}
            </p>
          ) : null}
          {personal.handle.trim() ? (
            <p
              className="truncate leading-snug opacity-90"
              style={{
                fontSize: sizes.subtitleFontSize,
                fontFamily: fontFamilyStyle(bodyFontFamily),
                fontWeight: bodyFontWeight,
                color: textColor,
              }}
            >
              {personal.handle}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  const { business } = state;
  if (!hasBusinessHandleContent(business, logoUrl)) return null;

  const website = business.websiteUrl.trim();

  return (
    <div
      className={cn(
        'flex w-full min-w-0 items-center gap-3',
        logoUrl && website ? 'justify-between' : website ? 'justify-end' : 'justify-start',
        className
      )}
      style={style}
    >
      {logoUrl ? (
        <div
          className="flex shrink-0 items-center"
          style={{
            height: sizes.logoHeight,
            maxWidth: sizes.logoMaxWidth,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt=""
            className="block h-full w-auto max-w-full object-contain object-left"
            style={{
              maxHeight: sizes.logoHeight,
              maxWidth: sizes.logoMaxWidth,
            }}
          />
        </div>
      ) : null}
      {website ? (
        <p
          className={cn(
            'min-w-0 truncate font-bold',
            logoUrl ? 'ml-auto text-right' : 'text-right'
          )}
          style={{
            fontSize: sizes.nameFontSize,
            fontFamily: fontFamilyStyle(bodyFontFamily),
            fontWeight: HANDLE_NAME_FONT_WEIGHT,
            color: textColor,
          }}
        >
          {website}
        </p>
      ) : null}
    </div>
  );
}
