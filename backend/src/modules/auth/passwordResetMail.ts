import { renderMail, type Mail } from '../../shared/mail/mailTemplate';

export function passwordResetMail(url: string): Mail {
  return renderMail({
    subject: 'Reset your Naplinc password',
    preview: 'The link works for one hour.',
    heading: 'Choose a new password',
    blocks: [
      { kind: 'text', text: 'Someone asked to reset the password of your Naplinc account. If it was you, continue here:' },
      { kind: 'button', label: 'Choose a new password', url },
      { kind: 'text', text: 'The link works for one hour and only once.' },
    ],
    footer: 'If you did not ask for this, you can ignore this email. Your password stays as it is.',
  });
}
