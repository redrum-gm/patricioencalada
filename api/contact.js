const nodemailer = require("nodemailer");

const MAX_NAME = 100;
const MAX_EMAIL = 200;
const MAX_MESSAGE = 2000;
const EMAIL_RE = /^[^\s@,;<>()"\[\]\\]+@[^\s@,;<>()"\[\]\\]+\.[^\s@,;<>()"\[\]\\]+$/;

const MAX_BODY_BYTES = 8 * 1024;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_KEYS = 500;
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_TIMEOUT_MS = 5000;

// Best-effort only: serverless instances don't share memory, so this throttles
// a single warm instance and resets on cold starts.
const rateBuckets = new Map();

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function clientKey(req) {
  const forwarded = req.headers && req.headers["x-forwarded-for"];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof value === "string" && value.trim()) {
    const first = value.split(",")[0].trim();
    if (first) return first;
  }
  const socketIp = req.socket && req.socket.remoteAddress;
  return socketIp || "unknown";
}

function pruneBuckets(now) {
  for (const [key, bucket] of rateBuckets) {
    if (now >= bucket.reset) rateBuckets.delete(key);
  }
  // Still over the cap (many live keys): drop the oldest ones. Map keeps
  // insertion order, so the first key is the least recently created.
  while (rateBuckets.size > RATE_LIMIT_MAX_KEYS) {
    rateBuckets.delete(rateBuckets.keys().next().value);
  }
}

// Returns 0 when the request is allowed, or the seconds to wait when limited.
function rateLimit(key, now) {
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.reset) {
    rateBuckets.set(key, { count: 1, reset: now + RATE_LIMIT_WINDOW_MS });
    if (rateBuckets.size > RATE_LIMIT_MAX_KEYS) pruneBuckets(now);
    return 0;
  }
  bucket.count += 1;
  if (bucket.count > RATE_LIMIT_MAX) {
    return Math.max(1, Math.ceil((bucket.reset - now) / 1000));
  }
  return 0;
}

function bodyBytes(body) {
  if (body === undefined || body === null) return 0;
  if (Buffer.isBuffer(body)) return body.length;
  if (typeof body === "string") return Buffer.byteLength(body, "utf8");
  try {
    return Buffer.byteLength(JSON.stringify(body), "utf8");
  } catch (e) {
    return MAX_BODY_BYTES + 1;
  }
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

// Fail-closed: a missing token, a timeout or a network error all count as a
// failed check. The browser falls back to mailto with the message already
// written, so a real enquiry is not lost.
async function verifyTurnstile(token, remoteIp, secret) {
  if (!token || !secret) return false;
  try {
    const res = await fetch(TURNSTILE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        response: token,
        remoteip: remoteIp
      }),
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS)
    });
    const result = await res.json();
    if (!result.success) {
      console.error("contact: turnstile rejected:", result["error-codes"]);
    }
    return result.success === true;
  } catch (error) {
    console.error("contact: turnstile verify failed:", error.message);
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const ip = clientKey(req);
  const retryAfter = rateLimit(ip, Date.now());
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({ error: "Too many requests" });
  }

  if (bodyBytes(req.body) > MAX_BODY_BYTES) {
    return res.status(413).json({ error: "Payload too large" });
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

  const turnstileSecret = (process.env.TURNSTILE_SECRET_KEY || "").trim();
  if (!turnstileSecret) {
    console.error("contact: TURNSTILE_SECRET_KEY is not set");
    return res.status(500).json({ error: "Verification is not configured" });
  }
  if (!(await verifyTurnstile(clean(body.turnstileToken), ip, turnstileSecret))) {
    return res.status(400).json({ error: "Verification failed" });
  }

  const user = (process.env.GMAIL_USER || "").trim();
  // Google shows App Passwords as four groups of four; SMTP wants the 16
  // characters without spaces.
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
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
      subject: `Message from – ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      html: `<p><strong>Name:</strong> ${safeName}<br><strong>Email:</strong> ${safeEmail}</p><p>${safeMessage}</p>`
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("contact: sendMail failed:", error.message);
    return res.status(502).json({ error: "Could not send" });
  }
};
