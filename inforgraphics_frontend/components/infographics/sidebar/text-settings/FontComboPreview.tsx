"use client";

import { useEffect } from "react";
import { fontFamilyStyle, loadGoogleFonts } from "@/lib/fonts/google-fonts";
import { PICKER_CARD_PREVIEW_CLASS } from "@/lib/theme/pickerDialogLayout";
import { cn } from "@/lib/utils";
import { useDesignThemeStore } from "@/stores/designThemeStore";

type FontComboPreviewProps = {
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  className?: string;
};

export function FontComboPreview({
  headingFontFamily,
  headingFontWeight,
  bodyFontFamily,
  bodyFontWeight,
  className,
}: FontComboPreviewProps) {
  const background = useDesignThemeStore((s) => s.tokens.background);
  const textColor = useDesignThemeStore((s) => s.tokens.textPrimary);
  const textSecondary = useDesignThemeStore((s) => s.tokens.textSecondary);

  useEffect(() => {
    loadGoogleFonts(
      [
        { family: headingFontFamily, weight: headingFontWeight },
        { family: bodyFontFamily, weight: bodyFontWeight },
      ],
      `infographic-font-preview-${headingFontFamily}-${bodyFontFamily}`
    );
  }, [headingFontFamily, headingFontWeight, bodyFontFamily, bodyFontWeight]);

  return (
    <div
      className={cn(
        PICKER_CARD_PREVIEW_CLASS,
        "flex flex-col justify-center gap-4 px-6 py-6 text-left",
        className
      )}
      style={{ backgroundColor: background, color: textColor }}
    >
      <p
        className="text-sm leading-snug"
        style={{
          fontFamily: fontFamilyStyle(bodyFontFamily),
          fontWeight: bodyFontWeight,
          color: textSecondary,
        }}
      >
        And you will read this last
      </p>
      <p
        className="text-xl font-bold leading-tight sm:text-2xl"
        style={{
          fontFamily: fontFamilyStyle(headingFontFamily),
          fontWeight: headingFontWeight,
        }}
      >
        You will read this first
      </p>
      <p
        className="text-base leading-relaxed opacity-90"
        style={{
          fontFamily: fontFamilyStyle(bodyFontFamily),
          fontWeight: bodyFontWeight,
        }}
      >
        Then you will read this
      </p>
    </div>
  );
}
