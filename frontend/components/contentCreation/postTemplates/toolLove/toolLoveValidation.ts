import type { ToolLoveFormState } from './toolLoveTypes';

export type ToolLoveValidation = {
  valid: boolean;
  errors: Partial<Record<keyof ToolLoveFormState, string>>;
};

export function validateToolLoveForm(form: ToolLoveFormState): ToolLoveValidation {
  const errors: Partial<Record<keyof ToolLoveFormState, string>> = {};

  const name = form.toolName.trim();
  if (name.length < 2) errors.toolName = 'Enter the tool name (at least 2 characters).';
  else if (name.length > 80) errors.toolName = 'Tool name is too long.';

  const does = form.whatItDoes.trim();
  if (does.length < 20) errors.whatItDoes = 'Describe what it does (at least 20 characters).';
  else if (does.length > 500) errors.whatItDoes = 'Keep this under 500 characters.';

  const use = form.howYouUseIt.trim();
  if (use.length < 30) errors.howYouUseIt = 'Explain how you use it (at least 30 characters).';
  else if (use.length > 1000) errors.howYouUseIt = 'Keep this under 1000 characters.';

  const who = form.whoShouldTryIt.trim();
  if (who.length > 200) errors.whoShouldTryIt = 'Keep this under 200 characters.';

  const limit = form.limitation.trim();
  if (limit.length > 300) errors.limitation = 'Keep this under 300 characters.';

  const cta = form.cta.trim();
  if (cta.length > 200) errors.cta = 'Keep this under 200 characters.';

  return { valid: Object.keys(errors).length === 0, errors };
}
