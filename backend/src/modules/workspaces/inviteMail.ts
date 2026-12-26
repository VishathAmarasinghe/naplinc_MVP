import { renderMail, type Mail } from '../../shared/mail/mailTemplate';

export function inviteMail(input: {
  inviterName: string;
  workspaceName: string;
  role: string;
  url: string;
  days: number;
}): Mail {
  const { inviterName, workspaceName, role, url, days } = input;
  return renderMail({
    subject: `${inviterName} invited you to ${workspaceName} on Naplinc`,
    preview: `Join as ${role}. The link works for ${days} days.`,
    heading: 'You are invited to a workspace',
    blocks: [
      {
        kind: 'text',
        text: [
          { strong: inviterName },
          ' invited you to join ',
          { strong: workspaceName },
          ' as ',
          { strong: role },
          '. Naplinc is where the team writes, reviews and plans its LinkedIn posts.',
        ],
      },
      { kind: 'button', label: 'Accept the invitation', url },
      { kind: 'text', text: `Sign in or create an account with this email address. The link works for ${days} days.` },
    ],
    footer: 'If you did not expect this invitation, you can ignore this email.',
  });
}
