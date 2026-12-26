import nodemailer from 'nodemailer';
import { config } from '../config';
import { LOGO_PNG_BASE64 } from './logo';
import { buildMailOptions } from './mailOptions';
import { LOGO_CID, type Mail } from './mailTemplate';

export { escapeHtml } from './mailOptions';

export const transporter = nodemailer.createTransport(buildMailOptions(config.mail));

/** Resolves when the mail server has taken the email, rejects when it did not. */
export async function sendMail(to: string, { subject, html, text }: Mail): Promise<void> {
  await transporter.sendMail({
    from: config.mail.from,
    // An object, so that an address is never read as a list of addresses
    to: { name: '', address: to },
    subject,
    html,
    text,
    // Keeps out-of-office answers away
    headers: { 'Auto-Submitted': 'auto-generated' },
    attachments: [
      {
        filename: 'naplinc.png',
        content: LOGO_PNG_BASE64,
        encoding: 'base64',
        contentType: 'image/png',
        cid: LOGO_CID,
        contentDisposition: 'inline',
      },
    ],
  });
}

/** An address in the web app. */
export const appUrl = (path: string) => `${config.frontendUrl.replace(/\/+$/, '')}${path}`;
