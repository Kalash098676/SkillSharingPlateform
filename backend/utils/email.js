import nodemailer from 'nodemailer';
import config from '../config/env.js';

export const emailEnabled = Boolean(config.smtp.host && config.smtp.user);

const transporter = emailEnabled
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    })
  : null;

export async function sendEmail({ to, subject, html, text }) {
  if (!transporter) {
    console.log(`[email disabled] To: ${to} | ${subject}\n${text || ''}`);
    return false;
  }
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, html, text });
    return true;
  } catch (err) {
    console.error('Email send failed:', err.message);
    return false;
  }
}

export const emailLayout = (title, body) => `
<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#0f172a">
  <h2 style="color:#6d28d9;margin:0 0 8px">SkillBridge</h2>
  <h3 style="margin:0 0 16px">${title}</h3>
  ${body}
  <p style="color:#64748b;font-size:12px;margin-top:32px">Share What You Know. Learn What You Love.</p>
</div>`;
