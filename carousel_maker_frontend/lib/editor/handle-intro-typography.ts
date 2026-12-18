import type {
  HandleAvatarShape,
  PersonalHandleConfig,
} from '@/lib/editor/slide-handle-intro';
import { ptToThumbnailPx } from '@/lib/editor/slide-typography';

/** Name line — same scale as body (paragraph font). */
export const HANDLE_NAME_TO_BODY_RATIO = 10 / 14;

/** Handle / subtitle line — slightly smaller than name. */
export const HANDLE_SUBTITLE_TO_BODY_RATIO = 8 / 14;

/** Avatar diameter at 1080px reference width (scale = 1). */
export const HANDLE_AVATAR_SIZE_BASE = 70;

export const HANDLE_AVATAR_SIZE_MIN = 56;

/** Business logo height at reference scale. */
export const HANDLE_LOGO_HEIGHT_BASE = 40;

export const HANDLE_NAME_FONT_WEIGHT = 600;

export interface HandleIntroSizes {
  nameFontSize: number;
  subtitleFontSize: number;
  avatarSize: number;
  logoHeight: number;
  logoMaxWidth: number;
}

export function resolveHandleAvatarBorderColor(
  personal: Pick<PersonalHandleConfig, 'avatarBorderColor'>,
  paletteTextColor: string
): string {
  return personal.avatarBorderColor.trim() || paletteTextColor;
}

export function resolveHandleAvatarBorderWidth(
  personal: Pick<PersonalHandleConfig, 'avatarBorderWidth'>,
  scale: number
): number {
  return Math.max(0, personal.avatarBorderWidth * scale);
}

export function resolveHandleAvatarBorderRadius(
  personal: Pick<PersonalHandleConfig, 'avatarShape' | 'avatarBorderRadius'>,
  scale: number
): string | number {
  if (personal.avatarShape === 'circle') return '9999px';
  return Math.max(0, personal.avatarBorderRadius * scale);
}

export function getHandleIntroSizes(args: {
  bodyPt: number;
  scale: number;
  renderWidth: number;
}): HandleIntroSizes {
  const { bodyPt, scale, renderWidth } = args;
  const namePt = bodyPt * HANDLE_NAME_TO_BODY_RATIO;
  const subtitlePt = bodyPt * HANDLE_SUBTITLE_TO_BODY_RATIO;

  return {
    nameFontSize: ptToThumbnailPx(namePt, renderWidth),
    subtitleFontSize: ptToThumbnailPx(subtitlePt, renderWidth),
    avatarSize: Math.max(HANDLE_AVATAR_SIZE_MIN, HANDLE_AVATAR_SIZE_BASE * scale),
    logoHeight: Math.max(28, HANDLE_LOGO_HEIGHT_BASE * scale),
    logoMaxWidth: Math.max(80, 120 * scale),
  };
}
