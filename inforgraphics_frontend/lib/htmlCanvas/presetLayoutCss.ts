import type { CanvasPreset } from "@/types/infographic";

const CANVAS_ROOT_ID = "rnd-canvas";

/**
 * Preset-specific layout tuning so the infographic fits 1080×1080 and 1080×1350
 * without clipping or post-stabilization reflow.
 */
export function presetLayoutCss(preset: CanvasPreset): string {
  const root = `#${CANVAS_ROOT_ID}`;

  if (preset === "linkedin_1_1") {
    return `
      ${root} .artboard {
        padding: 30px 36px 22px;
      }
      ${root} .layout {
        gap: 10px;
      }
      ${root} .hero .headline {
        font-size: 72px;
        letter-spacing: -1.3px;
        line-height: 0.9;
      }
      ${root} .headline h1 {
        font-size: 72px;
        letter-spacing: -1.3px;
        line-height: 0.9;
      }
      ${root} .watermark {
        top: 52px;
        font-size: 11px;
      }
      ${root} .row2,
      ${root} .row3,
      ${root} .rowBottom {
        gap: 10px;
      }
      ${root} .cardHead {
        font-size: 18px;
        padding: 9px 12px;
      }
      ${root} .cardBody {
        padding: 11px 12px 12px;
      }
      ${root} .list {
        gap: 8px;
      }
      ${root} .li,
      ${root} .topic {
        padding: 8px 9px;
      }
      ${root} .copy p,
      ${root} .topic span {
        font-size: 12px;
      }
      ${root} .leadBox {
        min-height: 50px;
        padding: 8px 8px;
        font-size: 11px;
      }
      ${root} .step {
        min-height: 92px;
        padding: 8px 10px;
      }
      ${root} .comment {
        min-height: 72px;
        padding: 8px 10px;
        font-size: 11px;
      }
      ${root} .footer {
        padding-top: 8px;
      }
      ${root} .footerLeft {
        font-size: 12px;
      }
    `;
  }

  return `
    ${root} .artboard {
      padding: 40px 44px 34px;
    }
    ${root} .layout {
      gap: 14px;
    }
    ${root} .hero .headline {
      font-size: 96px;
      letter-spacing: -1.6px;
    }
    ${root} .headline h1 {
      font-size: 96px;
      letter-spacing: -1.6px;
    }
    ${root} .row2,
    ${root} .row3,
    ${root} .rowBottom {
      gap: 14px;
    }
    ${root} .cardHead {
      font-size: 22px;
      padding: 12px 16px;
    }
    ${root} .cardBody {
      padding: 14px 14px 16px;
    }
    ${root} .leadBox {
      min-height: 58px;
    }
    ${root} .step {
      min-height: 110px;
    }
    ${root} .comment {
      min-height: 86px;
    }
  `;
}
