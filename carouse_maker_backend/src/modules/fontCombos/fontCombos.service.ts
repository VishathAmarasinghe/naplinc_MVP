import prisma from '../../shared/database/prisma';
import { FONT_COMBO_CATEGORIES } from './fontCombos.constants';
import type { CarouselFontComboDto, CarouselFontCombosResponse } from './fontCombos.types';

function buildLabel(heading: string, body: string): string {
  return `${heading} + ${body}`;
}

function toDto(row: {
  id: string;
  slug: string;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  categories: string[];
  isFeatured: boolean;
  sortOrder: number;
}): CarouselFontComboDto {
  return {
    id: row.id,
    slug: row.slug,
    label: buildLabel(row.headingFontFamily, row.bodyFontFamily),
    headingFontFamily: row.headingFontFamily,
    headingFontWeight: row.headingFontWeight,
    bodyFontFamily: row.bodyFontFamily,
    bodyFontWeight: row.bodyFontWeight,
    categories: row.categories,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
  };
}

export class FontCombosService {
  async list(category?: string): Promise<CarouselFontCombosResponse> {
    const rows = await prisma.carouselFontCombo.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { headingFontFamily: 'asc' }],
    });

    let combos = rows.map(toDto);

    if (category && category !== 'all') {
      if (category === 'featured') {
        combos = combos.filter((c: CarouselFontComboDto) => c.isFeatured);
      } else {
        combos = combos.filter((c: CarouselFontComboDto) =>
          c.categories.includes(category)
        );
      }
    }

    return {
      categories: FONT_COMBO_CATEGORIES.map((c) => ({ key: c.key, label: c.label })),
      combos,
    };
  }

  async getById(id: string): Promise<CarouselFontComboDto | null> {
    const row = await prisma.carouselFontCombo.findFirst({
      where: { id, isActive: true },
    });
    return row ? toDto(row) : null;
  }
}

export const fontCombosService = new FontCombosService();
