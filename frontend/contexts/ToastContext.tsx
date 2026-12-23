'use client';

/**
 * Global toasts. Use `useToast()` in components, or `emitToast()` from non-React code
 * (Redux thunks, axios interceptors).
 */

import * as React from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { getToastEventName, type ToastEventDetail, type ToastSeverity } from '@/utils/toastEvents';

function showToast(message: string, severity: ToastSeverity = 'info') {
  toast[severity](message);
}

const toastApi = {
  showToast,
  showSuccess: (message: string) => showToast(message, 'success'),
  showError: (message: string) => showToast(message, 'error'),
  showInfo: (message: string) => showToast(message, 'info'),
  showWarning: (message: string) => showToast(message, 'warning'),
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    const eventName = getToastEventName();
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<ToastEventDetail>).detail;
      if (detail?.message) showToast(detail.message, detail.severity || 'error');
    };
    window.addEventListener(eventName, handler);
    return () => window.removeEventListener(eventName, handler);
  }, []);

  return (
    <>
      {children}
      <Toaster position="bottom-right" />
    </>
  );
}

export function useToast() {
  return toastApi;
}
