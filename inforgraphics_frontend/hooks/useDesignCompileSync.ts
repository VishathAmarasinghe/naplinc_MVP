"use client";

import { useEffect } from "react";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

/** Recompile the layout when color palette or font selection changes. */
export function useDesignCompileSync() {
  const syncDesignSystemToDocument = useLayoutSessionStore(
    (s) => s.syncDesignSystemToDocument
  );

  const paletteId = useDesignThemeStore((s) => s.paletteId);
  const tokens = useDesignThemeStore((s) => s.tokens);
  const isCustom = useDesignThemeStore((s) => s.isCustom);

  const comboId = useDesignFontStore((s) => s.comboId);
  const headingFontFamily = useDesignFontStore((s) => s.headingFontFamily);
  const headingFontWeight = useDesignFontStore((s) => s.headingFontWeight);
  const bodyFontFamily = useDesignFontStore((s) => s.bodyFontFamily);
  const bodyFontWeight = useDesignFontStore((s) => s.bodyFontWeight);
  const fontMode = useDesignFontStore((s) => s.mode);

  useEffect(() => {
    syncDesignSystemToDocument();
  }, [
    syncDesignSystemToDocument,
    paletteId,
    tokens,
    isCustom,
    comboId,
    headingFontFamily,
    headingFontWeight,
    bodyFontFamily,
    bodyFontWeight,
    fontMode,
  ]);
}
