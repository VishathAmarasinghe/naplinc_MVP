'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

type LayoutChromeContextValue = {
  hideChrome: boolean;
  setHideChrome: (hide: boolean) => void;
};

const LayoutChromeContext = createContext<LayoutChromeContextValue | null>(null);

export function LayoutChromeProvider({ children }: { children: React.ReactNode }) {
  const [hideChrome, setHideChromeState] = useState(false);
  const setHideChrome = useCallback((hide: boolean) => {
    setHideChromeState(hide);
  }, []);

  const value = useMemo(
    () => ({ hideChrome, setHideChrome }),
    [hideChrome, setHideChrome]
  );

  return (
    <LayoutChromeContext.Provider value={value}>{children}</LayoutChromeContext.Provider>
  );
}

export function useLayoutChrome(): LayoutChromeContextValue {
  const ctx = useContext(LayoutChromeContext);
  if (!ctx) {
    return { hideChrome: false, setHideChrome: () => {} };
  }
  return ctx;
}
