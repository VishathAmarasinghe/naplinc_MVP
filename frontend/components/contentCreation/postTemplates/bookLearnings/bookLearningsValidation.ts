import type { BookLearningsFormState } from './bookLearningsTypes';

export type BookLearningsValidation = {
  valid: boolean;
  errors: Partial<Record<keyof BookLearningsFormState, string>>;
};

export function validateBookLearningsForm(form: BookLearningsFormState): BookLearningsValidation {
  const errors: Partial<Record<keyof BookLearningsFormState, string>> = {};

  const title = form.bookTitle.trim();
  if (title.length < 2) errors.bookTitle = 'Enter the book title (at least 2 characters).';
  else if (title.length > 120) errors.bookTitle = 'Book title is too long.';

  const author = form.author.trim();
  if (author.length < 2) errors.author = 'Enter the author name.';
  else if (author.length > 80) errors.author = 'Author name is too long.';

  const takeaways = form.keyTakeaways.trim();
  if (takeaways.length < 40) {
    errors.keyTakeaways = 'Add a few takeaways (at least 40 characters).';
  } else if (takeaways.length > 2000) {
    errors.keyTakeaways = 'Shorten your takeaways (max 2000 characters).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
