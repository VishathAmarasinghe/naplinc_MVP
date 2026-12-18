/** Carousel Maker API — dedicated backend (`carouse_maker_backend`). */
export const CAROUSEL_API_CONFIG = {
  BASE_URL:
    process.env.NEXT_PUBLIC_CAROUSEL_API_URL || 'http://localhost:5510/api',
} as const;
