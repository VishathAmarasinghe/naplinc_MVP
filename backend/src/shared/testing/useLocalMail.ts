/**
 * Loaded before every test (`ts-node -r`). Values that are set already win over .env, so a test
 * can never send mail through the real account that .env may hold.
 */
Object.assign(process.env, {
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_USER: '',
  SMTP_PASS: '',
  SMTP_SECURITY: 'none',
  MAIL_FROM: 'Naplinc <noreply@naplinc.test>',
});
