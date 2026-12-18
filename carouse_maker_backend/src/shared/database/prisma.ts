import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { carouselPrisma?: PrismaClient };

const prisma = globalForPrisma.carouselPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.carouselPrisma = prisma;
}

/** Ensures schema was generated (e.g. after adding CarouselFontCombo). */
export function assertPrismaModels(): void {
  const client = prisma as PrismaClient & {
    carouselFontCombo?: unknown;
    carouselColorPalette?: unknown;
  };
  if (!client.carouselColorPalette || !client.carouselFontCombo) {
    throw new Error(
      'Prisma client is out of date. Run: npx prisma generate && npm run seed — then restart the API.'
    );
  }
}

assertPrismaModels();

export default prisma;
