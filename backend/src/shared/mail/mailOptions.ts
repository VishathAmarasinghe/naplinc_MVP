import type SMTPTransport from 'nodemailer/lib/smtp-transport';

export type MailSettings = {
  host: string;
  port: number;
  user?: string;
  pass?: string;
  /** `none`, `starttls` or `tls`. Guessed from host and port when empty. */
  security?: string;
};

const LOCAL_HOSTS = ['localhost', '127.0.0.1', 'mailpit'];

function guessSecurity({ host, port }: MailSettings): string {
  if (LOCAL_HOSTS.includes(host)) return 'none';
  return port === 465 ? 'tls' : 'starttls';
}

export function buildMailOptions(mail: MailSettings): SMTPTransport.Options {
  const security = mail.security?.trim().toLowerCase() || guessSecurity(mail);
  if (!['none', 'starttls', 'tls'].includes(security)) {
    throw new Error('SMTP_SECURITY must be none, starttls or tls.');
  }
  return {
    host: mail.host,
    port: mail.port,
    secure: security === 'tls',
    requireTLS: security === 'starttls',
    ignoreTLS: security === 'none',
    auth: mail.user ? { user: mail.user, pass: mail.pass } : undefined,
  };
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** For every name or text from a person that is placed in an email. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}
