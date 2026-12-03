// Client permission to be named and quoted (the optional step on /review).
// Each submission is the client's written permission: it is saved to the
// private Blob store under review-permissions/, emailed to the team, and a
// copy of exactly what they agreed to is emailed back to the client.
//
// Env: same as /api/intake (BLOB_READ_WRITE_TOKEN, INTAKE_TO, EMAIL_FROM,
// EMAIL_FROM_NAME, RESEND_API_KEY or SENDGRID_API_KEY).

import { put } from "@vercel/blob";
import { sendMail, esc } from "./_mail.js";

// Keep in step with the wording on review/index.html. Bump the version when
// the wording changes so every saved record says what the person agreed to.
const CONSENT_VERSION = "2026-12-03";
const PERMISSIONS = {
  name: "Name our organization as a Mindful Measures client",
  quote: "Quote our words, credited as written below",
  logo: "Show our logo next to the quote or client list",
};
const PLACES = "the Mindful Measures website, proposals, presentations and social media";
const TERMS =
  "Mindful Measures will show me the exact wording before anything is published, and I can withdraw this permission at any time by emailing info@mindfulmeasuresinc.com.";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function clean(body) {
  const granted = Array.isArray(body.permissions) ? body.permissions.filter((p) => p in PERMISSIONS) : [];
  const r = {
    name: str(body.name, 120),
    title: str(body.title, 120),
    organization: str(body.organization, 160),
    email: str(body.email, 200).toLowerCase(),
    project: str(body.project, 200),
    quote: str(body.quote, 2000),
    credit: str(body.credit, 200),
    permissions: [...new Set(granted)],
    confirm: body.confirm === true,
  };
  const errors = [];
  if (!r.name) errors.push("Your name is required.");
  if (!r.organization) errors.push("Your organization is required.");
  if (!EMAIL_RE.test(r.email)) errors.push("A valid email address is required, so we can send you a copy.");
  if (!r.permissions.length) errors.push("Tick at least one thing you are happy for us to do.");
  if (r.permissions.includes("quote") && r.quote.length < 5) errors.push("Add the words you are happy for us to quote.");
  if (!r.confirm) errors.push("Tick the box confirming you can give this permission for your organization.");
  return { r, errors };
}

function summary(r) {
  const credit = r.credit || [r.name, r.title, r.organization].filter(Boolean).join(", ");
  const lines = r.permissions.map((p) => PERMISSIONS[p]);
  return { credit, lines };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  } catch {
    return res.status(400).json({ ok: false, errors: ["Something went wrong reading the form. Please try again."] });
  }

  // Bots: a hidden field people never see, and a form filled in under 3 seconds.
  if (str(body.website, 200) || (Number(body.elapsedMs) > 0 && Number(body.elapsedMs) < 3000)) {
    return res.status(200).json({ ok: true });
  }

  const { r, errors } = clean(body);
  if (errors.length) return res.status(400).json({ ok: false, errors });

  const receivedAt = new Date().toISOString();
  const id = `${receivedAt.slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;
  const { credit, lines } = summary(r);
  const record = {
    id,
    receivedAt,
    consentVersion: CONSENT_VERSION,
    name: r.name,
    title: r.title,
    organization: r.organization,
    email: r.email,
    project: r.project,
    permissions: r.permissions,
    permissionsText: lines,
    places: PLACES,
    terms: TERMS,
    quote: r.permissions.includes("quote") ? r.quote : "",
    credit,
    confirmedAuthority: r.confirm,
    ip: (req.headers["x-forwarded-for"] || "").split(",")[0].trim(),
    userAgent: str(req.headers["user-agent"] || "", 300),
  };

  let saved = false;
  try {
    await put(`review-permissions/${id}.json`, JSON.stringify(record, null, 2), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
    });
    saved = true;
  } catch (e) {
    console.error("review-permission: blob save failed", e);
  }

  const quoteBlock = record.quote ? `\n\nWords we may quote:\n"${record.quote}"\nCredited as: ${credit}` : "";
  const agreed = `${lines.map((l) => `- ${l}`).join("\n")}\n\nWhere: ${PLACES}.\n${TERMS}${quoteBlock}`;
  const agreedHtml = `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<p>Where: ${esc(PLACES)}.<br>${esc(TERMS)}</p>${
    record.quote
      ? `<p><b>Words we may quote:</b></p><blockquote style="border-left:3px solid #6c30fc;margin:0;padding:4px 12px">${esc(record.quote)}</blockquote><p>Credited as: <b>${esc(credit)}</b></p>`
      : ""
  }`;

  const team = process.env.INTAKE_TO || "info@reignos.com";
  const notified = await sendMail({
    to: team,
    subject: `Client permission received: ${r.organization} (${r.permissions.join(", ")})`,
    text: `Written permission ${id} from ${r.name}${r.title ? `, ${r.title}` : ""}, ${r.organization} <${r.email}>\nProject: ${r.project || "-"}\nReceived: ${receivedAt}\n\nThey agreed to:\n${agreed}\n\nNothing goes public until they approve the exact wording.`,
    html: `<div style="font-family:sans-serif;line-height:1.5"><h2>Client permission received</h2>
<p><b>${esc(r.name)}</b>${r.title ? `, ${esc(r.title)}` : ""}, <b>${esc(r.organization)}</b> &lt;${esc(r.email)}&gt;<br>Project: ${esc(r.project || "-")}<br>Received: ${esc(receivedAt)} · record ${esc(id)}</p>
<p>They agreed to:</p>${agreedHtml}
<p style="color:#888;font-size:12px">Saved in the private Blob store as review-permissions/${esc(id)}.json. Send them the exact wording before anything is published.</p></div>`,
    replyTo: r.email,
  });
  if (!notified.ok) console.error("review-permission: team email not sent:", notified.error);

  const first = r.name.split(/\s+/)[0];
  const copied = await sendMail({
    to: r.email,
    subject: "Your permission, for your records | Mindful Measures",
    text: `Hi ${first},\n\nThank you! Here is a copy of what you gave Mindful Measures permission to do on behalf of ${r.organization}:\n\n${agreed}\n\nTo change or withdraw this, just reply to this email.\n\nReginald Reed\nMindful Measures Inc.\n414-399-1592 · info@mindfulmeasuresinc.com`,
    html: `<div style="font-family:sans-serif;line-height:1.5"><p>Hi ${esc(first)},</p>
<p>Thank you! Here is a copy of what you gave Mindful Measures permission to do on behalf of <b>${esc(r.organization)}</b>:</p>${agreedHtml}
<p>To change or withdraw this, just reply to this email.</p>
<p>Reginald Reed<br>Mindful Measures Inc.<br>414-399-1592 · info@mindfulmeasuresinc.com</p></div>`,
    replyTo: team,
  });
  if (!copied.ok) console.error("review-permission: copy to client not sent:", copied.error);

  if (!saved && !notified.ok) {
    return res.status(500).json({ ok: false, errors: ["Something went wrong on our side. Please try again in a minute, or email info@mindfulmeasuresinc.com."] });
  }
  return res.status(200).json({ ok: true, id, copySent: copied.ok });
}
