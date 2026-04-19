/**
 * Global toast event bus.
 * Allows non-React code (e.g. axios interceptors, Redux thunks) to trigger toast messages.
 */

export type ToastSeverity = 'success' | 'error' | 'info' | 'warning';

const TOAST_EVENT = 'naplinc-toast';

export interface ToastEventDetail {
  message: string;
  severity: ToastSeverity;
}

export function emitToast(message: string, severity: ToastSeverity = 'info'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: { message, severity } as ToastEventDetail,
    })
  );
}

export function getToastEventName(): string {
  return TOAST_EVENT;
}
