import type { IconDefinition } from "@/types/iconStyles";
import type { LayoutComponent } from "@/types/layoutDocument";
import { DEFAULT_ICON_COLOR } from "./iconServer";

/**
 * Resolves icon metadata from structured `icon` or legacy `iconId` (`prefix:name`).
 */
export function parseIconFromComponent(
  component: LayoutComponent
): IconDefinition | null {
  if (component.kind !== "icon") {
    return null;
  }

  if (component.icon?.prefix && component.icon?.name) {
    return {
      prefix: component.icon.prefix,
      name: component.icon.name,
      color: component.icon.color ?? DEFAULT_ICON_COLOR,
    };
  }

  if (component.iconId) {
    const parsed = parseIconId(component.iconId);
    if (parsed) {
      return { ...parsed, color: DEFAULT_ICON_COLOR };
    }
  }

  return null;
}

export function parseIconId(iconId: string): Omit<IconDefinition, "color"> | null {
  const trimmed = iconId.trim();
  if (!trimmed) return null;

  const colon = trimmed.indexOf(":");
  if (colon > 0 && colon < trimmed.length - 1) {
    return {
      prefix: trimmed.slice(0, colon),
      name: trimmed.slice(colon + 1),
    };
  }

  const slash = trimmed.indexOf("/");
  if (slash > 0 && slash < trimmed.length - 1) {
    return {
      prefix: trimmed.slice(0, slash),
      name: trimmed.slice(slash + 1).replace(/\.svg$/i, ""),
    };
  }

  return null;
}

export function formatIconId(icon: Pick<IconDefinition, "prefix" | "name">): string {
  return `${icon.prefix}:${icon.name}`;
}
