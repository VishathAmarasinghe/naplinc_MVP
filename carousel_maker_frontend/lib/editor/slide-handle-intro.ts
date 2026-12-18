export type HandleBrandType = 'personal' | 'business';

export type HandleOrientation = 'top' | 'bottom';

export type HandleAvatarShape = 'circle' | 'square';

export interface PersonalHandleConfig {
  name: string;
  handle: string;
  enabled: boolean;
  introOutroOnly: boolean;
  orientation: HandleOrientation;
  /** circle = full round; square uses avatarBorderRadius */
  avatarShape: HandleAvatarShape;
  /** Empty string = use slide palette text color */
  avatarBorderColor: string;
  /** Border width in px at 1080px reference width */
  avatarBorderWidth: number;
  /** Corner radius in px at 1080 reference (square shape only) */
  avatarBorderRadius: number;
}

export interface BusinessHandleConfig {
  websiteUrl: string;
  enabled: boolean;
  introOutroOnly: boolean;
}

export interface SlideHandleIntroState {
  brandType: HandleBrandType;
  personal: PersonalHandleConfig;
  business: BusinessHandleConfig;
}

export const DEFAULT_PERSONAL_HANDLE: PersonalHandleConfig = {
  name: '',
  handle: '',
  enabled: true,
  introOutroOnly: true,
  orientation: 'bottom',
  avatarShape: 'circle',
  avatarBorderColor: '',
  avatarBorderWidth: 2,
  avatarBorderRadius: 12,
};

export const DEFAULT_BUSINESS_HANDLE: BusinessHandleConfig = {
  websiteUrl: '',
  enabled: true,
  introOutroOnly: true,
};

export const DEFAULT_HANDLE_INTRO_STATE: SlideHandleIntroState = {
  brandType: 'personal',
  personal: { ...DEFAULT_PERSONAL_HANDLE },
  business: { ...DEFAULT_BUSINESS_HANDLE },
};
