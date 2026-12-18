import type { PostTemplateSharedSettings } from '../types';

export type BookLearningsFormState = {
  bookTitle: string;
  author: string;
  keyTakeaways: string;
  whoItsFor: string;
  favoriteQuote: string;
  personalAngle: string;
  cta: string;
};

export const EMPTY_BOOK_LEARNINGS_FORM: BookLearningsFormState = {
  bookTitle: '',
  author: '',
  keyTakeaways: '',
  whoItsFor: '',
  favoriteQuote: '',
  personalAngle: '',
  cta: '',
};

export type BookLearningsFormWithSettings = BookLearningsFormState & PostTemplateSharedSettings;
