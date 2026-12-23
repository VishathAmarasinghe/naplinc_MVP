"use client";

import { useState } from "react";
import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  paletteCategoryFromDocument,
  regenerateAlternateDesign,
} from "@/lib/layout/regenerateDesign";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

export function RegenerateDesignButton() {
  const [loading, setLoading] = useState(false);
  const designSystem = useLayoutSessionStore(
    (s) => s.layoutDocument.meta.designSystem
  );
  const syncDesignSystemToDocument = useLayoutSessionStore(
    (s) => s.syncDesignSystemToDocument
  );

  async function handleRegenerate() {
    setLoading(true);
    try {
      const paletteCategory = paletteCategoryFromDocument(designSystem);
      await regenerateAlternateDesign({
        paletteCategory,
        fontCategory: "all",
      });
      syncDesignSystemToDocument();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="w-full text-xs"
      disabled={loading}
      onClick={() => void handleRegenerate()}
    >
      <Shuffle className="mr-1.5 h-3.5 w-3.5" />
      {loading ? "Applying…" : "Regenerate colors & fonts"}
    </Button>
  );
}
