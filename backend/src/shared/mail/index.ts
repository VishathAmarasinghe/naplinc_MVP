import nodemailer from 'nodemailer';
import { config } from '../config';
import { buildMailOptions } from './mailOptions';

export { escapeHtml } from './mailOptions';

export const transporter = nodemailer.createTransport(buildMailOptions(config.mail));

export const sendMail = async (to: string, subject: string, html: string) => {
  return await transporter.sendMail({
    from: config.mail.from,
    to,
    subject,
    html,
  });
};
