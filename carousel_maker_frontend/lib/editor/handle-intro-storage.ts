import type { SlideHandleIntroState } from '@/lib/editor/slide-handle-intro';
import { DEFAULT_HANDLE_INTRO_STATE } from '@/lib/editor/slide-handle-intro';

export const HANDLE_HEADSHOT_STORAGE_KEY = 'carousel_handle_intro_headshot';
export const HANDLE_LOGO_STORAGE_KEY = 'carousel_handle_intro_logo';
export const HANDLE_CONFIG_STORAGE_KEY = 'carousel_handle_intro_config';

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadHeadshotFromStorage(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(HANDLE_HEADSHOT_STORAGE_KEY);
}

export function saveHeadshotToStorage(dataUrl: string | null): void {
  if (!canUseStorage()) return;
  if (dataUrl) {
    window.localStorage.setItem(HANDLE_HEADSHOT_STORAGE_KEY, dataUrl);
  } else {
    window.localStorage.removeItem(HANDLE_HEADSHOT_STORAGE_KEY);
  }
}

export function loadLogoFromStorage(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(HANDLE_LOGO_STORAGE_KEY);
}

export function saveLogoToStorage(dataUrl: string | null): void {
  if (!canUseStorage()) return;
  if (dataUrl) {
    window.localStorage.setItem(HANDLE_LOGO_STORAGE_KEY, dataUrl);
  } else {
    window.localStorage.removeItem(HANDLE_LOGO_STORAGE_KEY);
  }
}

export function loadHandleIntroConfigFromStorage(): SlideHandleIntroState {
  if (!canUseStorage()) return { ...DEFAULT_HANDLE_INTRO_STATE };

  try {
    const raw = window.localStorage.getItem(HANDLE_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HANDLE_INTRO_STATE };
    const parsed = JSON.parse(raw) as Partial<SlideHandleIntroState>;
    return {
      brandType: parsed.brandType === 'business' ? 'business' : 'personal',
      personal: { ...DEFAULT_HANDLE_INTRO_STATE.personal, ...parsed.personal },
      business: { ...DEFAULT_HANDLE_INTRO_STATE.business, ...parsed.business },
    };
  } catch {
    return { ...DEFAULT_HANDLE_INTRO_STATE };
  }
}

export function saveHandleIntroConfigToStorage(config: SlideHandleIntroState): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(HANDLE_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export async function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}
