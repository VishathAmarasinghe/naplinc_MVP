/** Wrap source text so the model treats it as data; a closing tag inside the text is escaped. */
export function untrusted(text: string, label: string): string {
  const inner = text.replace(/<\/untrusted_source/gi, '&lt;/untrusted_source');
  return `<untrusted_source id="${label.replace(/[^\w-]/g, '_')}">${inner}</untrusted_source>`;
}
