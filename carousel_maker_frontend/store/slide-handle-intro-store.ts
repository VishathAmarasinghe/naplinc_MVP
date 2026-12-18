'use client';

import { create } from 'zustand';
import {
  loadHandleIntroConfigFromStorage,
  loadHeadshotFromStorage,
  loadLogoFromStorage,
  saveHandleIntroConfigToStorage,
  saveHeadshotToStorage,
  saveLogoToStorage,
} from '@/lib/editor/handle-intro-storage';
import type {
  BusinessHandleConfig,
  HandleBrandType,
  PersonalHandleConfig,
  SlideHandleIntroState,
} from '@/lib/editor/slide-handle-intro';
import { DEFAULT_HANDLE_INTRO_STATE } from '@/lib/editor/slide-handle-intro';

interface SlideHandleIntroStore extends SlideHandleIntroState {
  headshotUrl: string | null;
  logoUrl: string | null;
  hydrated: boolean;
  hydrateFromStorage: () => void;
  setBrandType: (brandType: HandleBrandType) => void;
  setPersonal: (patch: Partial<PersonalHandleConfig>) => void;
  setBusiness: (patch: Partial<BusinessHandleConfig>) => void;
  setHeadshotUrl: (url: string | null) => void;
  setLogoUrl: (url: string | null) => void;
}

function persistConfig(state: SlideHandleIntroState) {
  saveHandleIntroConfigToStorage({
    brandType: state.brandType,
    personal: state.personal,
    business: state.business,
  });
}

export const useSlideHandleIntroStore = create<SlideHandleIntroStore>((set, get) => ({
  ...DEFAULT_HANDLE_INTRO_STATE,
  headshotUrl: null,
  logoUrl: null,
  hydrated: false,

  hydrateFromStorage: () => {
    if (get().hydrated) return;
    const config = loadHandleIntroConfigFromStorage();
    set({
      ...config,
      headshotUrl: loadHeadshotFromStorage(),
      logoUrl: loadLogoFromStorage(),
      hydrated: true,
    });
  },

  setBrandType: (brandType) => {
    set({ brandType });
    persistConfig(get());
  },

  setPersonal: (patch) => {
    set((state) => {
      const personal = { ...state.personal, ...patch };
      return { personal };
    });
    persistConfig(get());
  },

  setBusiness: (patch) => {
    set((state) => {
      const business = { ...state.business, ...patch };
      return { business };
    });
    persistConfig(get());
  },

  setHeadshotUrl: (url) => {
    saveHeadshotToStorage(url);
    set({ headshotUrl: url });
  },

  setLogoUrl: (url) => {
    saveLogoToStorage(url);
    set({ logoUrl: url });
  },
}));
