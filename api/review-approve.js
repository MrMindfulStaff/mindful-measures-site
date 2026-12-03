// Private review desk for Reginald. Every link into it is signed, so only
// someone holding a link from a review email can open it.
//   GET  ?inbox=1&sig=…          all reviews: waiting, published, private
//   GET  ?id=<id>&sig=…          one review: preview + Approve / Unpublish
//   POST ?id=<id>&sig=… action=approve|unpublish (+ facebook=1)
// GET never changes anything (email scanners open links); only the button
// on the page (a POST) publishes.

import { list } from "@vercel/blob";
import { esc } from "./_mail.js";
import {
  SITE, validId, sign, verify, approveUrl, inboxUrl, loadReview, loadPublished, savePublished, removePublished,
  publicRow, loadFacebook, facebookConfigured, postToFacebook, deleteFacebookPost,
} from "./_reviews.js";

const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Mindful Measures reviews</title>
<link rel="icon" href="/assets/brand/mm-font.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Sora:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<style>
 main{padding:40px 0 80px} .wrap{max-width:860px}
 h1{font-size:clamp(1.8rem,4vw,2.4rem)} .muted{color:var(--muted)}
 .box{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:24px;margin-top:20px}
 .stars{color:#ffc531;font-size:1.3rem;letter-spacing:2px}
 blockquote{margin:10px 0 0;font-size:1.1rem;line-height:1.6;white-space:pre-line}
 .who{margin-top:12px;font-weight:600} .who small{display:block;color:var(--muted);font-weight:400}
 .tag{display:inline-block;padding:3px 10px;border-radius:999px;font:600 .78rem Inter,sans-serif;letter-spacing:.04em}
 .t-wait{background:rgba(255,197,49,.15);color:#ffd66b} .t-pub{background:rgba(16,175,152,.18);color:#5fe0c8} .t-priv{background:rgba(255,255,255,.08);color:var(--muted)}
 ul.perm{margin:8px 0 0;padding-left:20px;color:var(--muted)}
 .row{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}
 .actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:18px;align-items:center}
 label.chk{display:flex;gap:10px;align-items:center;color:var(--text)} label.chk input{width:18px;height:18px;accent-color:var(--violet)}
 .note{padding:12px 16px;border-radius:12px;margin-top:16px;font-size:.95rem}
 .ok{background:rgba(16,175,152,.12);border:1px solid rgba(16,175,152,.4)} .warn{background:rgba(255,197,49,.1);border:1px solid rgba(255,197,49,.4)} .err{background:rgba(224,0,242,.1);border:1px solid rgba(224,0,242,.4)}
 .preview img{width:100%;max-width:420px;border-radius:14px;border:1px solid var(--line);display:block;margin-top:10px}
 a.item{display:block;text-decoration:none;color:inherit} a.item:hover .box{border-color:rgba(255,255,255,.25)}
 .btn-danger{background:rgba(224,0,242,.15);border:1px solid rgba(224,0,242,.5);box-shadow:none}
</style></head><body><header class="nav"><div class="wrap nav-in"><a href="/" class="brand"><img src="/assets/brand/mm-font.svg" alt="" width="40" height="30"><span>Mindful Measures</span></a></div></header>
<main><div class="wrap">${body}</div></main></body></html>`;
}

function send(res, status, html) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.status(status).send(html);
}

function status(rec, pub) {
  if (pub) return '<span class="tag t-pub">PUBLISHED</span>';
  if ((rec.permissions || []).includes("publish")) return '<span class="tag t-wait">WAITING FOR YOU</span>';
  return '<span class="tag t-priv">PRIVATE (no permission to publish)</span>';
}

async function inbox(res) {
  const recs = [];
  let cursor;
  do {
    const p = await list({ prefix: "reviews/", cursor, limit: 1000 });
    for (const b of p.blobs) {
      const id = b.pathname.slice("reviews/".length).replace(/\.json$/, "");
      if (validId(id)) recs.push(id);
    }
    cursor = p.hasMore ? p.cursor : undefined;
  } while (cursor);
  recs.sort().reverse();
  const loaded = await Promise.all(recs.slice(0, 200).map((id) => Promise.all([loadReview(id), loadPublished(id)])));
  loaded.sort((a, b) => String((b[0] || {}).receivedAt).localeCompare(String((a[0] || {}).receivedAt)));
  const items = [];
  for (const [rec, pub] of loaded) {
    if (!rec) continue;
    const id = rec.id;
    items.push(`<a class="item" href="${esc(approveUrl(id))}"><div class="box"><div class="row"><span class="stars">${stars(rec.rating)}</span>${status(rec, pub)}</div>
<blockquote>${esc(rec.review.length > 280 ? rec.review.slice(0, 280) + "…" : rec.review)}</blockquote>
<div class="who">${esc(rec.name)}${rec.organization ? `, ${esc(rec.organization)}` : ""}<small>${esc(String(rec.receivedAt).slice(0, 10))} · ${esc(rec.email)}</small></div></div></a>`);
  }
  const fb = await loadFacebook().catch(() => null);
  return send(res, 200, page("All reviews", `<p class="eyebrow">Private</p><h1>All reviews</h1>
<p class="muted">Every review sent through mindfulmeasuresinc.com/review, newest first. Open one to see how it will look and to approve it. Keep this link private.</p>
<p class="muted">Facebook: ${fb ? `connected to <b>${esc(fb.pageName || fb.pageId)}</b>` : facebookConfigured() ? `not connected. <a href="${SITE}/api/facebook-connect?sig=${sign("connect", "facebook")}">Connect Facebook</a>` : "not set up yet (approved reviews still go on the website)."}</p>
${items.length ? items.join("") : '<div class="box muted">No reviews yet.</div>'}`));
}

async function detail(req, res, id, note = "") {
  const [rec, pub] = await Promise.all([loadReview(id), loadPublished(id)]);
  if (!rec) return send(res, 404, page("Not found", `<h1>Review not found</h1><p class="muted">It may not have saved. Check the review email.</p>`));
  const canPublish = (rec.permissions || []).includes("publish");
  const fb = await loadFacebook().catch(() => null);
  const self = approveUrl(id);
  const perms = (rec.permissionsText || []).map((t) => `<li>${esc(t)}</li>`).join("");
  let actions = "";
  if (pub) {
    actions = `<form method="post" action="${esc(self)}" class="actions"><input type="hidden" name="action" value="unpublish">
<a class="btn" href="${SITE}/reviews/#${esc(id)}" target="_blank" rel="noopener">See it on the website</a>
${pub.facebookPostId ? `<a class="btn btn-ghost" href="https://www.facebook.com/${esc(pub.facebookPostId)}" target="_blank" rel="noopener">See it on Facebook</a>` : ""}
<button class="btn btn-danger" type="submit" onclick="return confirm('Take this review off the website${pub.facebookPostId ? " and delete the Facebook post" : ""}?')">Unpublish</button></form>`;
  } else if (canPublish) {
    actions = `<form method="post" action="${esc(self)}"><input type="hidden" name="action" value="approve">
<div class="actions">
<label class="chk"><input type="checkbox" checked disabled> Publish on mindfulmeasuresinc.com/reviews</label>
<label class="chk"><input type="checkbox" name="facebook" value="1" ${fb ? "checked" : "disabled"}> Post on the Facebook Page${fb ? "" : " (not connected)"}</label></div>
<p class="muted" style="margin-top:10px">Before approving: have you shown ${esc(rec.name.split(" ")[0])} how it will look? They were promised that.</p>
<div class="actions"><button class="btn" type="submit">Approve and publish</button></div></form>`;
  } else {
    actions = `<div class="note warn">${esc(rec.name)} did not give permission to publish this review, so it stays private. You can thank them and invite them to post it on Facebook themselves.</div>`;
  }
  const previewRow = publicRow(rec);
  return send(res, 200, page("Review", `<p><a href="${esc(inboxUrl())}">← All reviews</a></p>
<div class="row"><h1>Review from ${esc(rec.name)}</h1>${status(rec, pub)}</div>${note}
<div class="box"><p class="muted" style="margin:0">How it will appear on the website</p>
<div class="stars" style="margin-top:10px">${stars(previewRow.rating)}</div>
<blockquote>${esc(previewRow.review)}</blockquote>
<div class="who">${esc(previewRow.credit)}${previewRow.project ? `<small>${esc(previewRow.project)}</small>` : ""}</div></div>
${canPublish ? `<div class="box preview"><p class="muted" style="margin:0">Facebook post image</p><img src="${SITE}/api/review-image?id=${esc(id)}&amp;preview=${sign("preview", id)}" alt="Facebook image preview"></div>` : ""}
<div class="box"><p style="margin:0"><b>${esc(rec.name)}</b>${rec.title ? `, ${esc(rec.title)}` : ""}${rec.organization ? `, ${esc(rec.organization)}` : ""} · <a href="mailto:${esc(rec.email)}">${esc(rec.email)}</a><br>
<span class="muted">Sent ${esc(String(rec.receivedAt).replace("T", " ").slice(0, 16))} UTC · project: ${esc(rec.project || "-")}</span></p>
<p style="margin:12px 0 0"><b>Permission given</b></p>${perms ? `<ul class="perm">${perms}</ul>` : '<p class="muted" style="margin:4px 0 0">None.</p>'}</div>
<div class="box">${actions}</div>`));
}

async function readForm(req) {
  if (req.body && typeof req.body === "object") return req.body;
  let raw = typeof req.body === "string" ? req.body : "";
  if (!raw) for await (const c of req) raw += c;
  return Object.fromEntries(new URLSearchParams(raw));
}

export default async function handler(req, res) {
  const url = new URL(req.url, SITE);
  const q = Object.fromEntries(url.searchParams);

  if (q.inbox) {
    if (!verify("inbox", "all", q.sig)) return send(res, 403, page("Link expired", "<h1>This link is not valid</h1>"));
    return inbox(res);
  }
  const id = q.id;
  if (!validId(id) || !verify("approve", id, q.sig)) return send(res, 403, page("Link not valid", "<h1>This link is not valid</h1><p class='muted'>Open the review from its email.</p>"));

  if (req.method === "GET") return detail(req, res, id);
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).end(); }

  const form = await readForm(req);
  const rec = await loadReview(id);
  if (!rec) return detail(req, res, id);

  if (form.action === "approve") {
    if (!(rec.permissions || []).includes("publish")) {
      return detail(req, res, id, `<div class="note err">This review has no permission to publish.</div>`);
    }
    const row = publicRow(rec, { approvedAt: new Date().toISOString() });
    await savePublished(row);
    let fbNote = "";
    if (form.facebook === "1") {
      const r = await postToFacebook(row);
      if (r.ok) {
        await savePublished({ ...row, facebookPostId: r.postId });
        fbNote = " and posted to Facebook";
      } else {
        fbNote = `. Facebook post failed: ${esc(r.error)}`;
      }
    }
    return detail(req, res, id, `<div class="note ${fbNote.includes("failed") ? "warn" : "ok"}">Published on the website${fbNote}.</div>`);
  }

  if (form.action === "unpublish") {
    const pub = await loadPublished(id);
    let fbNote = "";
    if (pub && pub.facebookPostId) {
      const r = await deleteFacebookPost(pub.facebookPostId);
      fbNote = r.ok ? " and deleted the Facebook post" : `. Could not delete the Facebook post (${esc(r.error)}); remove it on Facebook`;
    }
    await removePublished(id).catch(() => {});
    return detail(req, res, id, `<div class="note ok">Taken off the website${fbNote}.</div>`);
  }

  return detail(req, res, id);
}
