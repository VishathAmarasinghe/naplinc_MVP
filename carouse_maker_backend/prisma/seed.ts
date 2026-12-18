import { PrismaClient } from '@prisma/client';

import { FONT_COMBO_SEEDS, parseFontName } from './font-combos.seed-data';

const prisma = new PrismaClient();

type PaletteSeed = {
  slug: string;
  variant: string;
  background: string;
  textColor: string;
  accentColor: string;
  sortOrder: number;
};

const PALETTES: PaletteSeed[] = [
  { slug: 'dark-1', variant: 'dark', background: '#26292c', textColor: '#d6d6d6', accentColor: '#ffffff', sortOrder: 0 },
  { slug: 'dark-2', variant: 'dark', background: '#1a2e47', textColor: '#ffffff', accentColor: '#60a5fa', sortOrder: 1 },
  { slug: 'dark-3', variant: 'dark', background: '#1a0066', textColor: '#f9fafb', accentColor: '#a78bfa', sortOrder: 2 },
  { slug: 'light-1', variant: 'light', background: '#ffffff', textColor: '#111827', accentColor: '#abbcd3', sortOrder: 0 },
  { slug: 'light-2', variant: 'light', background: '#f7fbff', textColor: '#2c3e50', accentColor: '#007bff', sortOrder: 1 },
  { slug: 'light-3', variant: 'light', background: '#f8fafc', textColor: '#111827', accentColor: '#16a34a', sortOrder: 2 },
  { slug: 'vibrant-1', variant: 'vibrant', background: '#674da0', textColor: '#ffffff', accentColor: '#fac318', sortOrder: 0 },
  { slug: 'vibrant-2', variant: 'vibrant', background: '#f4b94d', textColor: '#ffffff', accentColor: '#2b54b6', sortOrder: 1 },
  { slug: 'vibrant-3', variant: 'vibrant', background: '#55c3b6', textColor: '#000000', accentColor: '#f6dc7b', sortOrder: 2 },
  { slug: 'pastel-1', variant: 'pastel', background: '#ffeef2', textColor: '#374151', accentColor: '#ef7da0', sortOrder: 0 },
  { slug: 'pastel-2', variant: 'pastel', background: '#eaf4ff', textColor: '#1f2937', accentColor: '#8bbcff', sortOrder: 1 },
  { slug: 'pastel-3', variant: 'pastel', background: '#fff7e6', textColor: '#374151', accentColor: '#f5c06b', sortOrder: 2 },
  { slug: 'muted-1', variant: 'muted', background: '#254045', textColor: '#ffffff', accentColor: '#b0c0d1', sortOrder: 0 },
  { slug: 'muted-2', variant: 'muted', background: '#5a7b8c', textColor: '#ffffff', accentColor: '#eec887', sortOrder: 1 },
  { slug: 'muted-3', variant: 'muted', background: '#004085', textColor: '#ffffff', accentColor: '#b8daff', sortOrder: 2 },
];

async function main() {
  for (const palette of PALETTES) {
    await prisma.carouselColorPalette.upsert({
      where: { slug: palette.slug },
      create: palette,
      update: {
        variant: palette.variant,
        background: palette.background,
        textColor: palette.textColor,
        accentColor: palette.accentColor,
        sortOrder: palette.sortOrder,
        isActive: true,
      },
    });
  }
  console.log(`Seeded ${PALETTES.length} carousel color palettes.`);

  for (const combo of FONT_COMBO_SEEDS) {
    const heading = parseFontName(combo.heading);
    const body = parseFontName(combo.body);
    await prisma.carouselFontCombo.upsert({
      where: { slug: combo.slug },
      create: {
        slug: combo.slug,
        headingFontFamily: heading.family,
        headingFontWeight: heading.weight === '400' ? '700' : heading.weight,
        bodyFontFamily: body.family,
        bodyFontWeight: body.weight,
        categories: combo.categories,
        isFeatured: combo.isFeatured ?? false,
        sortOrder: combo.sortOrder,
        isActive: true,
      },
      update: {
        headingFontFamily: heading.family,
        headingFontWeight: heading.weight === '400' ? '700' : heading.weight,
        bodyFontFamily: body.family,
        bodyFontWeight: body.weight,
        categories: combo.categories,
        isFeatured: combo.isFeatured ?? false,
        sortOrder: combo.sortOrder,
        isActive: true,
      },
    });
  }
  console.log(`Seeded ${FONT_COMBO_SEEDS.length} carousel font combos.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
