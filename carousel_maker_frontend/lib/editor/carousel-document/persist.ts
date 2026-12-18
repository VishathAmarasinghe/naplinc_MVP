import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { SCHEMA_VERSION } from '@/lib/editor/carousel-document/schema';

export const CAROUSEL_DOCUMENT_STORAGE_KEY = 'carousel_document_v1';

export function loadDocumentFromLocalStorage(): CarouselDocument | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(CAROUSEL_DOCUMENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CarouselDocument;
    if (parsed.schemaVersion !== SCHEMA_VERSION) return null;
    if (!parsed.slides?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDocumentToLocalStorage(document: CarouselDocument): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CAROUSEL_DOCUMENT_STORAGE_KEY, JSON.stringify(document));
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

export function schedulePersistDocument(
  document: CarouselDocument,
  delayMs = 300
): void {
  if (typeof window === 'undefined') return;

  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveDocumentToLocalStorage({
      ...document,
      meta: { ...document.meta, updatedAt: new Date().toISOString() },
    });
  }, delayMs);
}

export function getDocumentJsonString(document: CarouselDocument, pretty = true): string {
  return JSON.stringify(document, null, pretty ? 2 : 0);
}
