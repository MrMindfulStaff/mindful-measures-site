// Client reviews from /review. Every review is saved privately; NOTHING is
// published automatically. A review appears on /reviews (and the Facebook
// Page) only after Reginald presses Approve on /api/review-approve, linked
// from the team email (see tools/reviews/README.md). If the client ticked a permission box, this
// submission is also their written permission: the exact wording they agreed
// to is stored with the review and emailed back to them.
//
// Saved to the private Blob store as reviews/<id>.json, emailed to the team
// inbox (INTAKE_TO), with a thank-you copy to the client.
// Env: BLOB_READ_WRITE_TOKEN, INTAKE_TO, EMAIL_FROM, EMAIL_FROM_NAME,
// RESEND_API_KEY or SENDGRID_API_KEY.

import { put } from "@vercel/blob";
import { sendMail, esc } from "./_mail.js";
import { approveUrl, inboxUrl } from "./_reviews.js";

// Keep in step with the wording on review/index.html. Bump the version when
// the wording changes so every saved record says what the person agreed to.
const CONSENT_VERSION = "2026-12-03b";
const PERMISSIONS = {
  publish: "Publish this review, credited as written below, on mindfulmeasuresinc.com and the Mindful Measures Facebook page",
  client: "Name our organization as a Mindful Measures client in proposals and presentations",
  logo: "Show our logo next to the review or client list",
};
const TERMS =
  "Mindful Measures will not change my words, will show me how it will appear before anything is published, and I can withdraw this permission at any time by emailing info@mindfulmeasuresinc.com.";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

function clean(body) {
  const granted = Array.isArray(body.permissions) ? body.permissions.filter((p) => p in PERMISSIONS) : [];
  const rating = Math.round(Number(body.rating));
  const r = {
    rating: rating >= 1 && rating <= 5 ? rating : 0,
    review: str(body.review, 3000),
    name: str(body.name, 120),
    title: str(body.title, 120),
    organization: str(body.organization, 160),
    email: str(body.email, 200).toLowerCase(),
    project: str(body.project, 200),
    credit: str(body.credit, 200),
    permissions: [...new Set(granted)],
    confirm: body.confirm === true,
  };
  const errors = [];
  if (!r.rating) errors.push("Choose a star rating.");
  if (r.review.length < 10) errors.push("Write a sentence or two for your review.");
  if (!r.name) errors.push("Your name is required.");
  if (!EMAIL_RE.test(r.email)) errors.push("A valid email address is required, so we can send you a copy.");
  if ((r.permissions.includes("client") || r.permissions.includes("logo")) && !r.organization)
    errors.push("Add your organization's name so we know who we may name.");
  if (r.permissions.length && !r.confirm) errors.push("Tick the box confirming you can give this permission.");
  return { r, errors };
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
  const credit = r.credit || [r.name, r.title, r.organization].filter(Boolean).join(", ");
  const lines = r.permissions.map((p) => PERMISSIONS[p]);
  const record = {
    id,
    receivedAt,
    rating: r.rating,
    review: r.review,
    name: r.name,
    title: r.title,
    organization: r.organization,
    email: r.email,
    project: r.project,
    credit,
    permissions: r.permissions,
    permissionsText: lines,
    terms: lines.length ? TERMS : "",
    consentVersion: CONSENT_VERSION,
    confirmedAuthority: r.confirm,
    ip: (req.headers["x-forwarded-for"] || "").split(",")[0].trim(),
    userAgent: str(req.headers["user-agent"] || "", 300),
  };

  let saved = false;
  try {
    await put(`reviews/${id}.json`, JSON.stringify(record, null, 2), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
    });
    saved = true;
  } catch (e) {
    console.error("review: blob save failed", e);
  }

  const permText = lines.length
    ? `They gave written permission to:\n${lines.map((l) => `- ${l}`).join("\n")}\nCredited as: ${credit}\n${TERMS}`
    : "No permission to publish: keep this review private (you may still thank them and invite them to post it on Facebook or Google themselves).";
  const permHtml = lines.length
    ? `<p><b>They gave written permission to:</b></p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p>Credited as: <b>${esc(credit)}</b><br><span style="color:#666">${esc(TERMS)}</span></p>`
    : `<p><b>No permission to publish:</b> keep this review private.</p>`;
  const canPublish = r.permissions.includes("publish");
  const approveLink = approveUrl(id);
  const inboxLink = inboxUrl();
  const publishHow = canPublish
    ? `Review & approve (website + Facebook): ${approveLink}\nShow them how it will look first. Nothing is public until you press Approve on that page.`
    : `Open it: ${approveLink}`;
  const buttons = `<p style="margin:18px 0 6px">${
    canPublish
      ? `<a href="${esc(approveLink)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#6c30fc;color:#fff;text-decoration:none;font-weight:600">Review &amp; approve</a> `
      : ""
  }<a href="${esc(inboxLink)}" style="display:inline-block;padding:12px 20px;border-radius:999px;border:1px solid #6c30fc;color:#6c30fc;text-decoration:none;font-weight:600">All reviews</a></p>${
    canPublish ? `<p style="color:#666;font-size:13px;margin:0">Nothing is public until you press Approve on that page. Show them how it will look first.</p>` : ""
  }`;

  const team = process.env.INTAKE_TO || "info@reignos.com";
  const notified = await sendMail({
    to: team,
    subject: `New review ${stars(r.rating)} from ${r.name}${r.organization ? `, ${r.organization}` : ""}${r.permissions.includes("publish") ? " (may publish)" : ""}`,
    text: `New review ${id} (${r.rating}/5) from ${r.name}${r.title ? `, ${r.title}` : ""}${r.organization ? `, ${r.organization}` : ""} <${r.email}>\nProject: ${r.project || "-"}\nReceived: ${receivedAt}\n\n"${r.review}"\n\n${permText}\n\n${publishHow}\nAll reviews: ${inboxLink}`,
    html: `<div style="font-family:sans-serif;line-height:1.5"><h2 style="margin:0 0 8px">New review <span style="color:#e0a100">${stars(r.rating)}</span></h2>
<p><b>${esc(r.name)}</b>${r.title ? `, ${esc(r.title)}` : ""}${r.organization ? `, <b>${esc(r.organization)}</b>` : ""} &lt;${esc(r.email)}&gt;<br>Project: ${esc(r.project || "-")}<br>Received: ${esc(receivedAt)} · review ${esc(id)}</p>
<blockquote style="border-left:3px solid #6c30fc;margin:0;padding:6px 14px;white-space:pre-wrap">${esc(r.review)}</blockquote>
${permHtml}${buttons}
<p style="color:#888;font-size:12px">Saved privately as reviews/${esc(id)}.json. Nothing is published automatically.</p></div>`,
    replyTo: r.email,
  });
  if (!notified.ok) console.error("review: team email not sent:", notified.error);

  const first = r.name.split(/\s+/)[0];
  const copyText = `Hi ${first},\n\nThank you for your review of Mindful Measures. Here is a copy:\n\n${stars(r.rating)}\n"${r.review}"\n\n${
    lines.length
      ? `You gave us permission to:\n${lines.map((l) => `- ${l}`).join("\n")}\nCredited as: ${credit}\n${TERMS}\n\n`
      : "You did not give us permission to publish it, so it stays private with our team.\n\n"
  }If you would like to share it with others too, you can paste it on our Facebook page: https://www.facebook.com/profile.php?id=61570591035166&sk=reviews\n\nTo change anything, just reply to this email.\n\nReginald Reed\nMindful Measures Inc.\n414-399-1592 · info@mindfulmeasuresinc.com`;
  const copyHtml = `<div style="font-family:sans-serif;line-height:1.5"><p>Hi ${esc(first)},</p>
<p>Thank you for your review of Mindful Measures. Here is a copy:</p>
<p style="color:#e0a100;font-size:18px;margin:0">${stars(r.rating)}</p>
<blockquote style="border-left:3px solid #6c30fc;margin:4px 0 12px;padding:6px 14px;white-space:pre-wrap">${esc(r.review)}</blockquote>
${
  lines.length
    ? `<p>You gave us permission to:</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p>Credited as: <b>${esc(credit)}</b><br>${esc(TERMS)}</p>`
    : "<p>You did not give us permission to publish it, so it stays private with our team.</p>"
}
<p>If you would like to share it with others too, you can paste it on <a href="https://www.facebook.com/profile.php?id=61570591035166&amp;sk=reviews">our Facebook page</a>.</p>
<p>To change anything, just reply to this email.</p>
<p>Reginald Reed<br>Mindful Measures Inc.<br>414-399-1592 · info@mindfulmeasuresinc.com</p></div>`;
  const copied = await sendMail({ to: r.email, subject: "Thank you for your review | Mindful Measures", text: copyText, html: copyHtml, replyTo: team });
  if (!copied.ok) console.error("review: copy to client not sent:", copied.error);

  if (!saved && !notified.ok) {
    return res.status(500).json({ ok: false, errors: ["Something went wrong on our side. Please try again in a minute, or email info@mindfulmeasuresinc.com."] });
  }
  return res.status(200).json({ ok: true, id });
}
