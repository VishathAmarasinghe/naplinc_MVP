import nodemailer from 'nodemailer';
import { config } from '../config';

export const transporter = nodemailer.createTransport({
  host: config.mail.host,
  port: config.mail.port,
  secure: false, // true for 465, false for other ports
  auth: config.mail.user ? {
    user: config.mail.user,
    pass: config.mail.pass,
  } : undefined,
});

export const sendMail = async (to: string, subject: string, html: string) => {
  return await transporter.sendMail({
    from: config.mail.from,
    to,
    subject,
    html,
  });
};
