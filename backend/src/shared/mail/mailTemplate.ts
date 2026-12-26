import { escapeHtml } from './mailOptions';

/** Plain text from the caller. It is escaped here, so no caller has to think of it. */
type Inline = string | { strong: string };
export type MailText = Inline | Inline[];

export type MailBlock =
  | { kind: 'text'; text: MailText }
  /** Something a person wrote: a note or a comment. */
  | { kind: 'quote'; label: string; text: string }
  /** The start of a post, drawn as a small card. */
  | { kind: 'post'; author: string; text: string; media: string | null }
  | { kind: 'facts'; rows: [string, string][] }
  | { kind: 'button'; label: string; url: string };

export type MailContent = {
  subject: string;
  /** Shown next to the subject in the list of a mail program. */
  preview: string;
  heading: string;
  blocks: MailBlock[];
  /** Why this person gets the email. */
  footer: string;
};

export type Mail = { subject: string; html: string; text: string };

export const LOGO_CID = 'naplinc-logo';

const COLOR = {
  page: '#f4f4f7',
  card: '#ffffff',
  soft: '#f7f7fa',
  border: '#dcdde5',
  text: '#21222c',
  muted: '#5f6472',
  brand: '#6044d2',
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** A header must be one line; anything else could add headers of its own. */
export const oneLine = (value: string) => value.replace(/[\r\n\u2028\u2029\u0000-\u001f]+/g, ' ').trim();

const lines = (value: string) => escapeHtml(value).replace(/\r\n?|\n/g, '<br>');
const parts = (text: MailText): Inline[] => (Array.isArray(text) ? text : [text]);
const inlineHtml = (text: MailText) =>
  parts(text)
    .map((part) => (typeof part === 'string' ? lines(part) : `<strong>${lines(part.strong)}</strong>`))
    .join('');
const inlineText = (text: MailText) =>
  parts(text)
    .map((part) => (typeof part === 'string' ? part : part.strong))
    .join('');

const table = (style: string, rows: string, attributes = '') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${attributes} style="${style}">${rows}</table>`;

function blockHtml(block: MailBlock): string {
  switch (block.kind) {
    case 'text':
      return `<p style="margin:0 0 20px;font-size:16px;line-height:24px;color:${COLOR.text};" class="ink">${inlineHtml(block.text)}</p>`;
    case 'quote':
      return table(
        'margin:0 0 20px;',
        `<tr><td class="soft" style="background:${COLOR.soft};border-radius:8px;padding:14px 16px;">
          <p class="muted" style="margin:0 0 4px;font-size:13px;line-height:18px;color:${COLOR.muted};">${lines(block.label)}</p>
          <p class="ink" style="margin:0;font-size:15px;line-height:22px;color:${COLOR.text};word-break:break-word;">${lines(block.text)}</p>
        </td></tr>`
      );
    case 'post':
      return table(
        `margin:0 0 20px;border:1px solid ${COLOR.border};border-radius:8px;border-collapse:separate;`,
        `<tr><td style="padding:16px;">
          <p class="ink" style="margin:0 0 8px;font-size:14px;line-height:20px;font-weight:600;color:${COLOR.text};">${lines(block.author)}</p>
          <p class="ink" style="margin:0;font-size:15px;line-height:22px;color:${COLOR.text};word-break:break-word;">${lines(block.text) || 'This post has no text.'}</p>
          ${block.media ? `<p class="muted" style="margin:12px 0 0;font-size:13px;line-height:18px;color:${COLOR.muted};">${lines(block.media)}</p>` : ''}
        </td></tr>`,
        'class="line"'
      );
    case 'facts':
      return table(
        'margin:0 0 20px;',
        block.rows
          .map(
            ([name, value]) => `<tr>
              <td class="muted" valign="top" width="110" style="padding:3px 12px 3px 0;font-size:14px;line-height:20px;color:${COLOR.muted};">${lines(name)}</td>
              <td class="ink" valign="top" style="padding:3px 0;font-size:14px;line-height:20px;color:${COLOR.text};word-break:break-word;">${lines(value)}</td>
            </tr>`
          )
          .join('')
      );
    case 'button': {
      const url = escapeHtml(block.url);
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr>
          <td bgcolor="${COLOR.brand}" style="border-radius:8px;background:${COLOR.brand};">
            <a href="${url}" target="_blank" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${lines(block.label)}</a>
          </td>
        </tr></table>
        <p class="muted" style="margin:0 0 20px;font-size:13px;line-height:18px;color:${COLOR.muted};">If the button does not work, copy this address into your browser:<br>
          <a href="${url}" target="_blank" class="muted" style="color:${COLOR.muted};word-break:break-all;">${url}</a></p>`;
    }
  }
}

function blockText(block: MailBlock): string {
  switch (block.kind) {
    case 'text':
      return inlineText(block.text);
    case 'quote':
      return `${block.label}\n${block.text.replace(/^/gm, '> ')}`;
    case 'post':
      return `${block.author}:\n${(block.text || 'This post has no text.').replace(/^/gm, '| ')}${block.media ? `\n| (${block.media})` : ''}`;
    case 'facts':
      return block.rows.map(([name, value]) => `${name}: ${value}`).join('\n');
    case 'button':
      return `${block.label}:\n${block.url}`;
  }
}

/** One email in the Naplinc design, with a plain text version for programs that show no HTML. */
export function renderMail({ subject, preview, heading, blocks, footer }: MailContent): Mail {
  const title = oneLine(subject);
  // The spaces keep a mail program from filling the preview with the first lines of the body
  const filler = '&#847;&zwnj;&nbsp;'.repeat(60);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(title)}</title>
<style>
  body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
  @media (max-width:600px) { .outer { padding:16px 12px !important; } .card { padding:24px 20px !important; } }
  @media (prefers-color-scheme:dark) {
    .page { background:#11131d !important; } .card { background:#181b25 !important; border-color:#353a4d !important; }
    .ink { color:#f2f2f2 !important; } .muted { color:#a3a8b5 !important; }
    .soft { background:#212431 !important; } .line { border-color:#353a4d !important; }
  }
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${COLOR.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(oneLine(preview))}${filler}</div>
${table(
  `background:${COLOR.page};font-family:${FONT};`,
  `<tr><td class="outer" align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="padding-right:8px;"><img src="cid:${LOGO_CID}" width="24" height="24" alt="" style="display:block;border:0;"></td>
        <td class="ink" style="font-size:17px;line-height:24px;font-weight:600;color:${COLOR.text};">Naplinc</td>
      </tr></table>
    </td></tr>
    <tr><td class="card" style="background:${COLOR.card};border:1px solid ${COLOR.border};border-radius:12px;padding:32px 32px 12px;">
      <h1 class="ink" style="margin:0 0 16px;font-size:22px;line-height:30px;font-weight:600;color:${COLOR.text};">${lines(heading)}</h1>
      ${blocks.map(blockHtml).join('\n')}
    </td></tr>
    <tr><td class="muted" style="padding:16px 4px 0;font-size:13px;line-height:18px;color:${COLOR.muted};">${lines(footer)}</td></tr>
  </table>
</td></tr>`,
  'class="page"'
)}
</body>
</html>`;
  const text = [heading, ...blocks.map(blockText), `--\n${footer}`].join('\n\n');
  return { subject: title, html, text };
}
