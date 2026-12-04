// Sends the "record your voice message" email via Gmail SMTP using an App
// Password (not the account password) — see README for how to create one.
// No new account needed: this reuses the Gmail address the store already uses.
const nodemailer = require("nodemailer");

function getTransport() {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

async function sendRecordingLinkEmail({ to, familyNameHint, recordUrl }) {
  const transport = getTransport();
  await transport.sendMail({
    from: `Whisprtree <${process.env.GMAIL_USER}>`,
    to,
    subject: "Record your voice message for your ornament 🎄",
    html: `
      <div style="font-family:Georgia,serif;max-width:480px;margin:auto;color:#3a2a14">
        <h2>Thank you for your order!</h2>
        <p>Your Voice Keepsake Ornament is almost ready to go into production — we just need
        your family name and a short voice message first.</p>
        <p style="text-align:center;margin:32px 0">
          <a href="${recordUrl}" style="background:#6b4f27;color:#fff;padding:14px 28px;
             border-radius:8px;text-decoration:none;font-size:16px">Record my message</a>
        </p>
        <p>It only takes two minutes. Once you submit it, we'll engrave your unique QR code
        and send your ornament to production.</p>
        <p style="color:#8a6d3b;font-size:13px">If the button doesn't work, open this link:<br>${recordUrl}</p>
      </div>`,
  });
}

module.exports = { sendRecordingLinkEmail };
