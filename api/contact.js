const nodemailer = require("nodemailer");

const MAX_NAME = 100;
const MAX_EMAIL = 200;
const MAX_MESSAGE = 2000;
const EMAIL_RE = /^[^\s@,;<>()"\[\]\\]+@[^\s@,;<>()"\[\]\\]+\.[^\s@,;<>()"\[\]\\]+$/;

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      return res.status(400).json({ error: "Invalid JSON" });
    }
  }
  body = body || {};

  const name = clean(body.name).replace(/\s+/g, " ");
  const email = clean(body.email);
  const message = clean(body.message).slice(0, MAX_MESSAGE);

  // Honeypot: bots fill hidden fields, people don't.
  if (clean(body.company)) return res.status(200).json({ ok: true });

  if (!name || name.length > MAX_NAME || !email || email.length > MAX_EMAIL || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Invalid fields" });
  }

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const to = process.env.CONTACT_TO || user;
  if (!user || !pass) {
    console.error("contact: GMAIL_USER / GMAIL_APP_PASSWORD are not set");
    return res.status(500).json({ error: "Mail is not configured" });
  }

  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass }
  });

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");

  try {
    await transport.sendMail({
      from: `"Patricio Encalada site" <${user}>`,
      to,
      replyTo: email,
      subject: `Class booking – ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      html: `<p><strong>Name:</strong> ${safeName}<br><strong>Email:</strong> ${safeEmail}</p><p>${safeMessage}</p>`
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("contact: sendMail failed:", error.message);
    return res.status(502).json({ error: "Could not send" });
  }
};
