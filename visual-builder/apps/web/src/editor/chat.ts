import { stopTyping } from './typing.ts';
import { useUi } from './ui.ts';

/** Opens the chat with the cursor in it; it says itself which part a message is about. */
export function askInChat(): void {
  stopTyping();
  useUi.setState({ chat: true });
  // The menu or bar this came from gives the keyboard back first.
  setTimeout(() => document.querySelector<HTMLTextAreaElement>('[data-chat-message]')?.focus(), 60);
}
