"use client";

import { useEffect } from "react";

const HMR_ROUTER_ERROR = "Router action dispatched before initialization";

/**
 * Dev-only guard for Next.js 16 HMR race where the client receives
 * ACTION_HMR_REFRESH before the app router dispatch queue is ready.
 * Performs a single full reload instead of spamming the console.
 */
export function DevHmrRecovery() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    let recovered = false;

    const recover = () => {
      if (recovered) return;
      recovered = true;
      window.setTimeout(() => {
        window.location.reload();
      }, 120);
    };

    const onError = (event: ErrorEvent) => {
      if (event.message?.includes(HMR_ROUTER_ERROR)) {
        event.preventDefault();
        recover();
      }
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const message =
        event.reason instanceof Error
          ? event.reason.message
          : String(event.reason ?? "");
      if (message.includes(HMR_ROUTER_ERROR)) {
        event.preventDefault();
        recover();
      }
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
