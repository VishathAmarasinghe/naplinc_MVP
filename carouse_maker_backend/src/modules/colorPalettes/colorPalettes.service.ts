import prisma from '../../shared/database/prisma';
import {
  CAROUSEL_PALETTE_VARIANTS,
  type CarouselPaletteVariantKey,
} from './colorPalettes.constants';
import type {
  CarouselColorPaletteDto,
  CarouselColorPalettesResponse,
  CarouselPaletteVariantGroupDto,
} from './colorPalettes.types';

function toDto(row: {
  id: string;
  slug: string;
  variant: string;
  background: string;
  textColor: string;
  accentColor: string;
  sortOrder: number;
}): CarouselColorPaletteDto {
  return {
    id: row.id,
    slug: row.slug,
    variant: row.variant,
    background: row.background,
    textColor: row.textColor,
    accentColor: row.accentColor,
    sortOrder: row.sortOrder,
  };
}

export class ColorPalettesService {
  async listGrouped(): Promise<CarouselColorPalettesResponse> {
    const rows = await prisma.carouselColorPalette.findMany({
      where: { isActive: true },
      orderBy: [{ variant: 'asc' }, { sortOrder: 'asc' }],
    });

    const byVariant = new Map<string, CarouselColorPaletteDto[]>();
    for (const row of rows) {
      const list = byVariant.get(row.variant) ?? [];
      list.push(toDto(row));
      byVariant.set(row.variant, list);
    }

    const knownKeys = new Set<string>(CAROUSEL_PALETTE_VARIANTS.map((v) => v.key));
    const variants: CarouselPaletteVariantGroupDto[] = CAROUSEL_PALETTE_VARIANTS.map(
      (meta) => ({
        key: meta.key,
        label: meta.label,
        palettes: byVariant.get(meta.key) ?? [],
      })
    );

    for (const [variantKey, palettes] of byVariant.entries()) {
      if (!knownKeys.has(variantKey) && palettes.length > 0) {
        variants.push({
          key: variantKey,
          label: variantKey.charAt(0).toUpperCase() + variantKey.slice(1),
          palettes,
        });
      }
    }

    return { variants };
  }

  async getById(id: string): Promise<CarouselColorPaletteDto | null> {
    const row = await prisma.carouselColorPalette.findFirst({
      where: { id, isActive: true },
    });
    return row ? toDto(row) : null;
  }

  isKnownVariant(variant: string): variant is CarouselPaletteVariantKey {
    return CAROUSEL_PALETTE_VARIANTS.some((v) => v.key === variant);
  }
}

export const colorPalettesService = new ColorPalettesService();
