export type ToolLoveFormState = {
  toolName: string;
  whatItDoes: string;
  howYouUseIt: string;
  whoShouldTryIt: string;
  limitation: string;
  cta: string;
};

export const EMPTY_TOOL_LOVE_FORM: ToolLoveFormState = {
  toolName: '',
  whatItDoes: '',
  howYouUseIt: '',
  whoShouldTryIt: '',
  limitation: '',
  cta: '',
};
