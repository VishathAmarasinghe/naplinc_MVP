"use client";

import { useEffect, useRef, type RefObject } from "react";
import {
  isRndMessage,
  RND_MESSAGE_SOURCE,
  type InspectorBridgeActions,
  type RndInboundMessage,
} from "@/lib/htmlCanvas/inspector/types";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

function postToIframe(
  iframeRef: RefObject<HTMLIFrameElement | null>,
  message: Omit<RndInboundMessage, "source">
) {
  const win = iframeRef.current?.contentWindow;
  if (!win) return;
  win.postMessage({ source: RND_MESSAGE_SOURCE, ...message }, "*");
}

export function useIframeInspectorBridge(
  iframeRef: RefObject<HTMLIFrameElement | null>
) {
  const setSelection = useHtmlCanvasSessionStore((s) => s.setSelection);
  const registerBridgeActions = useHtmlCanvasSessionStore(
    (s) => s.registerBridgeActions
  );
  const iframeRefStable = useRef(iframeRef);
  iframeRefStable.current = iframeRef;

  useEffect(() => {
    const actions: InspectorBridgeActions = {
      applyProperty: (uid, css, value) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:apply",
          uid,
          css,
          value,
        });
      },
      resetProperty: (uid, css) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:reset",
          uid,
          css,
        });
      },
      applyRangeProperty: (uid, css, value) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:applyRange",
          uid,
          css,
          value,
        });
      },
      resetRangeProperty: (uid, css) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:resetRange",
          uid,
          css,
        });
      },
      applyHighlight: (uid, value) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:applyHighlight",
          uid,
          value,
        });
      },
      resetHighlight: (uid) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:resetHighlight",
          uid,
        });
      },
      applyRangeHighlight: (uid, value) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:applyRangeHighlight",
          uid,
          value,
        });
      },
      resetRangeHighlight: (uid) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:resetRangeHighlight",
          uid,
        });
      },
      drillText: (uid) => {
        postToIframe(iframeRefStable.current, {
          type: "rnd:drillText",
          uid,
        });
      },
      clearSelection: () => {
        postToIframe(iframeRefStable.current, { type: "rnd:clearSelection" });
        setSelection(null);
      },
    };

    registerBridgeActions(actions);
    return () => registerBridgeActions(null);
  }, [registerBridgeActions, setSelection]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!isRndMessage(event.data)) return;
      const data = event.data;
      if (data.type === "rnd:select" || data.type === "rnd:snapshot") {
        if (data.snapshot) setSelection(data.snapshot);
      } else if (data.type === "rnd:deselect") {
        setSelection(null);
      }
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [setSelection]);
}
