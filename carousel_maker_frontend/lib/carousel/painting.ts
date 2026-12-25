'use client';

import { takeStyle } from '@vb/hands';
import { useCarousel } from './store';

/** Takes the look of the selected part; the next part that is clicked gets it. */
export function startPainting(id: string): void {
  const painting = takeStyle(id);
  if (painting) useCarousel.setState({ painting });
}
