// Shared email helper for the site's API routes (files starting with _ are
// not deployed as routes). Uses RESEND_API_KEY or SENDGRID_API_KEY, with
// EMAIL_FROM / EMAIL_FROM_NAME. Returns { ok, error }; never throws.

export async function sendMail({ to, subject, text, html, replyTo }) {
  const from = process.env.EMAIL_FROM;
  const fromName = process.env.EMAIL_FROM_NAME || "Mindful Measures";
  if (!from) return { ok: false, error: "EMAIL_FROM not set" };
  try {
    let res;
    if (process.env.RESEND_API_KEY) {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${fromName} <${from}>`, to: [to], reply_to: replyTo, subject, text, html }),
      });
    } else if (process.env.SENDGRID_API_KEY) {
      res = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: from, name: fromName },
          reply_to: replyTo ? { email: replyTo } : undefined,
          subject,
          content: [{ type: "text/plain", value: text }, { type: "text/html", value: html }],
          tracking_settings: { click_tracking: { enable: false }, open_tracking: { enable: false } },
        }),
      });
    } else {
      return { ok: false, error: "no email key set" };
    }
    return res.ok ? { ok: true } : { ok: false, error: `${res.status} ${(await res.text()).slice(0, 200)}` };
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 200) };
  }
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
