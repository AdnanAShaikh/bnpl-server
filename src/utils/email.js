// Transactional email via Gmail SMTP (Nodemailer).
//
// Env:
//   EMAIL_USER      — the Gmail address to send from / authenticate as.
//   EMAIL_PASS      — a Google App Password (16 chars, 2-Step Verification must be
//                     on). NOT your normal Gmail password.
//   EMAIL_FROM_NAME — optional display name; defaults to "RUFAAD".
//
// Note: a personal Gmail account caps at ~500 recipients/day and can be flagged
// for high-volume sending. Fine for low-volume OTP; move to a verified-domain
// provider before scaling.

import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
 * Send one transactional email.
 * Returns { error } (never throws) so callers can branch without a try/catch and
 * a failure is never silent.
 * @returns {Promise<{ error: Error | null }>}
 */
export async function sendEmail({ to, subject, html }) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return { error: new Error("EMAIL_USER / EMAIL_PASS are not set") };
  }

  try {
    await transporter.sendMail({
      from: `"${process.env.EMAIL_FROM_NAME ?? "RUFAAD"}" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
    return { error: null };
  } catch (err) {
    return { error: err };
  }
}
