"use client";

import { useEffect } from "react";
import { buildDesignOverrideCss } from "@/lib/htmlCanvas/buildDesignOverrideCss";
import {
  buildGoogleFontsHref,
  loadGoogleFonts,
  type FontSpec,
} from "@/lib/fonts/google-fonts";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

/** Sync palette + font picks into HTML iframe srcdoc overrides. */
export function useHtmlDesignSync() {
  const setDesignOverrideCss = useHtmlCanvasSessionStore(
    (s) => s.setDesignOverrideCss
  );
  const setFontLinkHref = useHtmlCanvasSessionStore((s) => s.setFontLinkHref);

  const tokens = useDesignThemeStore((s) => s.tokens);
  const paletteId = useDesignThemeStore((s) => s.paletteId);
  const isCustom = useDesignThemeStore((s) => s.isCustom);

  const comboId = useDesignFontStore((s) => s.comboId);
  const headingFontFamily = useDesignFontStore((s) => s.headingFontFamily);
  const headingFontWeight = useDesignFontStore((s) => s.headingFontWeight);
  const bodyFontFamily = useDesignFontStore((s) => s.bodyFontFamily);
  const bodyFontWeight = useDesignFontStore((s) => s.bodyFontWeight);
  const fontMode = useDesignFontStore((s) => s.mode);

  useEffect(() => {
    const css = buildDesignOverrideCss(
      tokens,
      headingFontFamily,
      bodyFontFamily
    );
    setDesignOverrideCss(css);

    const specs: FontSpec[] = [
      { family: headingFontFamily, weight: headingFontWeight },
      { family: bodyFontFamily, weight: bodyFontWeight },
    ];
    loadGoogleFonts(specs, "infographic-html-editor-fonts");
    setFontLinkHref(buildGoogleFontsHref(specs));
  }, [
    tokens,
    paletteId,
    isCustom,
    comboId,
    headingFontFamily,
    headingFontWeight,
    bodyFontFamily,
    bodyFontWeight,
    fontMode,
    setDesignOverrideCss,
    setFontLinkHref,
  ]);
}
