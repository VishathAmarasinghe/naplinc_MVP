export type RichTextCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeThrough'
  | 'subscript'
  | 'superscript'
  | 'insertOrderedList'
  | 'insertUnorderedList'
  | 'hiliteColor'
  | 'removeFormat';

export function execRichTextCommand(command: RichTextCommand, value?: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

export function queryRichTextCommand(command: RichTextCommand): boolean {
  if (typeof document === 'undefined') return false;
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
}
