/**
 * Ids made in the browser. They are random and never look like the counted ones (`n12`), so an edit that has to be put on a
 * newer version of the carousel cannot meet an id that was given to something else meanwhile.
 */
function random(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
export const newPartId = (): string => `nx${random()}`;
export const newPageId = (): string => `px${random()}`;
export const newGroupId = (): string => `g${random()}`;
/** Names an edit that several steps join. */
export const newKey = random;
