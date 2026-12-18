import type { SlideCategory, SlideContent, SlideTextFieldKey } from '@/lib/editor/types';
import { isBookendCategory } from '@/lib/editor/bookend-slide';

export type SlideTextField = SlideTextFieldKey;

export const SLIDE_TEXT_FIELDS: SlideTextField[] = [
  'tagline',
  'title',
  'paragraph',
  'swipeLabel',
];

/** Footer fields on intro slides. */
export const INTRO_TEXT_FIELDS: SlideTextField[] = ['swipeLabel'];

/** Footer fields on outro slides (same field, CTA label in UI). */
export const OUTRO_TEXT_FIELDS: SlideTextField[] = ['swipeLabel'];

export const SLIDE_TEXT_FIELD_LABELS: Record<SlideTextField, string> = {
  tagline: 'Tagline',
  title: 'Title',
  paragraph: 'Paragraph',
  swipeLabel: 'Swipe text (inside corner)',
};

export function getBookendFooterTextFields(category: SlideCategory): SlideTextField[] {
  return isBookendCategory(category) ? ['swipeLabel'] : [];
}

export function getSlideTextFieldLabel(
  field: SlideTextField,
  category?: SlideCategory
): string {
  if (field === 'swipeLabel' && category === 'outro') {
    return 'Call to action (inside corner)';
  }
  return SLIDE_TEXT_FIELD_LABELS[field];
}

export function getCtaPlacementLabel(category: SlideCategory): string {
  return category === 'outro' ? 'CTA placement' : 'Swipe placement';
}

/** Fields default to enabled when not explicitly set to false. */
export function isSlideTextFieldEnabled(
  content: SlideContent,
  field: SlideTextField
): boolean {
  return content.enabledFields?.[field] !== false;
}

export function getSlideFieldHtml(content: SlideContent, field: SlideTextField): string {
  switch (field) {
    case 'tagline':
      return content.tagline ?? '';
    case 'title':
      return content.title;
    case 'paragraph':
      return content.paragraph;
    case 'swipeLabel':
      return content.swipeLabel ?? '';
    default:
      return '';
  }
}

export function hasIntroFooterFields(content: SlideContent): boolean {
  return content.swipeLabel !== undefined;
}

/** @deprecated Use hasIntroFooterFields */
export const hasBookendFooterFields = hasIntroFooterFields;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Plain text or legacy values → safe HTML for contenteditable. */
export function toRichHtml(value: string | undefined): string {
  if (!value) return '';
  if (/<[a-z][\s\S]*>/i.test(value)) return value;
  return escapeHtml(value).replace(/\n/g, '<br>');
}

export function richHtmlToPlain(html: string): string {
  if (typeof document === 'undefined') return html.replace(/<[^>]+>/g, '');
  const el = document.createElement('div');
  el.innerHTML = html;
  return el.textContent ?? '';
}
