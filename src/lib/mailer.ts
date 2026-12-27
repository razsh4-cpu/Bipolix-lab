import "server-only";
import nodemailer from "nodemailer";

// Outgoing mail through any SMTP account. With Gmail: SMTP_USER is the Gmail
// address and SMTP_PASSWORD a Google "app password" (not the normal password).
//   SMTP_USER, SMTP_PASSWORD             required
//   SMTP_HOST (default smtp.gmail.com), SMTP_PORT (default 465), MAIL_FROM (default SMTP_USER)
export function isMailConfigured() {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASSWORD?.trim());
}

export async function sendMail(message: { to: string; subject: string; text: string }) {
  const user = process.env.SMTP_USER!.trim();
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user, pass: process.env.SMTP_PASSWORD!.replace(/\s+/g, "") },
  });
  await transport.sendMail({ from: `LabOps <${process.env.MAIL_FROM?.trim() || user}>`, ...message });
}
