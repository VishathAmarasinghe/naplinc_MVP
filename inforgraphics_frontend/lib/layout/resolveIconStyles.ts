import { DEFAULT_ICON_COLOR } from "@/lib/icons/iconServer";
import type { IconDefinition } from "@/types/iconStyles";
import type { IconRenderStyles } from "@/types/iconStyles";

export function resolveIconRenderStyles(
  icon: IconDefinition,
  themePrimary?: string
): IconRenderStyles {
  return {
    prefix: icon.prefix,
    name: icon.name,
    color: themePrimary ?? icon.color ?? DEFAULT_ICON_COLOR,
  };
}
