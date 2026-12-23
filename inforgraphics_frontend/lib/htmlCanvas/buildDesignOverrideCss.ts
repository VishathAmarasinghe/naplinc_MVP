import type { DesignThemeTokens } from "@/lib/theme/designColors";
import { fontFamilyStyle } from "@/lib/fonts/google-fonts";

export function buildDesignOverrideCss(
  tokens: DesignThemeTokens,
  headingFontFamily: string,
  bodyFontFamily: string
): string {
  const heading = fontFamilyStyle(headingFontFamily);
  const body = fontFamilyStyle(bodyFontFamily);

  return `
    :root {
      --bg: ${tokens.background};
      --ink: ${tokens.textPrimary};
      --muted: ${tokens.textSecondary};
      --coral: ${tokens.primary};
      --sage: ${tokens.secondary};
      --orange: ${tokens.accent};
      --accent: ${tokens.primary};
      --stroke: ${tokens.border};
      --stroke-soft: color-mix(in srgb, ${tokens.border} 55%, transparent);

      --hdr-display-size: clamp(48px, 7.5vw, 72px);
      --hdr-title-size: clamp(32px, 5vw, 48px);
      --hdr-subtitle-size: clamp(16px, 2.5vw, 22px);
      --hdr-label-size: 12px;
      --hdr-metric-size: clamp(56px, 9vw, 88px);
      --hdr-gap: 12px;
      --hdr-padding-block: 8px;
      --hdr-highlight-bg: color-mix(in srgb, ${tokens.primary} 18%, transparent);
      --hdr-highlight-text: ${tokens.primary};
      --hdr-section-gap: 24px;

      --ftr-headline-size: clamp(18px, 2.8vw, 24px);
      --ftr-subline-size: clamp(13px, 2vw, 16px);
      --ftr-body-size: 14px;
      --ftr-cta-size: clamp(14px, 2.2vw, 18px);
      --ftr-pill-bg: ${tokens.primary};
      --ftr-pill-text: color-mix(in srgb, ${tokens.background} 92%, ${tokens.textPrimary});
      --ftr-dark-bg: color-mix(in srgb, ${tokens.textPrimary} 88%, transparent);
      --ftr-dark-text: color-mix(in srgb, ${tokens.background} 95%, ${tokens.textPrimary});
      --ftr-highlight-bg: color-mix(in srgb, ${tokens.primary} 18%, transparent);
      --ftr-highlight-text: ${tokens.primary};
      --ftr-metric-size: clamp(36px, 6vw, 52px);

      --crd-radius: 18px;
      --crd-teal: color-mix(in srgb, ${tokens.primary} 45%, ${tokens.secondary});
      --crd-teal-soft: color-mix(in srgb, var(--crd-teal) 18%, transparent);
    }
    body, #rnd-canvas {
      font-family: ${body};
    }
    h1, h2, h3, h4, h5, h6,
    .headline, .headline h1,
    .tileTitle, .label, .badge,
    .hdr-title, .hdr-display, .hdr-highlight, .hdr-metric, .hdr-label {
      font-family: ${heading};
    }
    .hdr-subtitle, .hdr-lead, .hdr-trail, .hdr-caption, .hdr-body-placeholder {
      font-family: ${body};
    }
    .ftr-headline, .ftr-cta, .ftr-hook, .ftr-handle, .ftr-prompt, .ftr-author-name,
    .ftr-metric, .ftr-proof-line, .ftr-framework-badge {
      font-family: ${heading};
    }
    .ftr-subline, .ftr-body, .ftr-body-placeholder, .ftr-label, .ftr-source,
    .ftr-credit, .ftr-disclaimer, .ftr-label-secondary {
      font-family: ${body};
    }
    .crd-header, .crd-v2-header, .crd-item-title, .crd-formula, .crd-feature, .crd-step-number,
    .crd-outlier-title, .crd-outlier-number, .crd-data-lead {
      font-family: ${heading};
    }
    .crd-item-body, .crd-grid-box, .crd-step, .crd-rank-table td,
    .crd-citation-header, .crd-rule-title, .crd-timeline-block-title, .crd-app-name {
      font-family: ${heading};
    }
    .crd-timeline-block-desc, .crd-app-info, .crd-rule-body, .crd-timeline-icon,
    .crd-sig-body, .crd-workflow-body, .crd-ship-body, .crd-brand-body, .crd-ranked-desc {
      font-family: ${body};
    }
    .crd-sig-header, .crd-sig-title, .crd-perspective-label, .crd-workflow-header,
    .crd-ship-banner, .crd-brand-banner, .crd-brand-title, .crd-ranked-banner, .crd-ranked-title,
    .crd-dept-title, .crd-profile-title, .crd-inside-banner, .crd-inside-hero-heading,
    .crd-usecase-banner, .crd-usecase-title, .crd-pricing-title, .crd-matrix-model,
    .crd-dir-title, .crd-status-header, .crd-blueprint-title, .crd-blueprint-tools-title,
    .crd-biz-banner, .crd-biz-panel-title, .crd-roadmap-banner, .crd-roadmap-title,
    .crd-model-header, .crd-pyramid-wedge-title, .crd-io-content-title, .crd-seg-acronym,
    .crd-audit-title, .crd-track-banner {
      font-family: ${heading};
    }
    .crd-dept-desc, .crd-use-when-text, .crd-report-text, .crd-profile-body, .crd-inside-row,
    .crd-usecase-body, .crd-pricing-body, .crd-matrix-usecase, .crd-matrix-verdict,
    .crd-dir-body, .crd-status-body, .crd-blueprint-intro, .crd-blueprint-step-body,
    .crd-biz-check-body, .crd-roadmap-desc, .crd-model-desc, .crd-pyramid-check-text,
    .crd-io-content, .crd-seg-mock-body, .crd-seg-row, .crd-domain-cell, .crd-track-item-text,
    .crd-audit-subtitle, .crd-audit-check-row, .crd-audit-score-label {
      font-family: ${body};
    }
  `.trim();
}
