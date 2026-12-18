"use client";

import { createContext, useContext } from "react";
import type { ArtboardDisplaySize } from "@/lib/layout/artboardDisplaySize";

const DEFAULT_DISPLAY: ArtboardDisplaySize = {
  width: 640,
  height: 640,
  displayScale: 640 / 1080,
};

const ArtboardDisplayContext =
  createContext<ArtboardDisplaySize>(DEFAULT_DISPLAY);

export function ArtboardDisplayProvider({
  value,
  children,
}: {
  value: ArtboardDisplaySize;
  children: React.ReactNode;
}) {
  return (
    <ArtboardDisplayContext.Provider value={value}>
      {children}
    </ArtboardDisplayContext.Provider>
  );
}

export function useArtboardDisplay(): ArtboardDisplaySize {
  return useContext(ArtboardDisplayContext);
}
