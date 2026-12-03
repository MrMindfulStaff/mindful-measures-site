// Shared helpers for reviews: signed approve links, private storage of
// submitted and published reviews, and the Facebook Page connection.
// Files starting with _ are not deployed as routes.
//
// Storage (private Vercel Blob store):
//   reviews/<id>.json            every submitted review (from /api/review)
//   reviews-published/<id>.json  approved reviews shown on /reviews
//   settings/facebook.json       the connected Facebook Page (token encrypted)
//
// Env: BLOB_READ_WRITE_TOKEN (also the signing key), META_APP_ID,
// META_APP_SECRET (Facebook connection), FB_PAGE_ID (optional; defaults to
// the Mindful Measures Inc Page), SITE_URL (optional).

import crypto from "node:crypto";
import { put, get, list, del } from "@vercel/blob";

export const SITE = (process.env.SITE_URL || "https://mindfulmeasuresinc.com").replace(/\/$/, "");
export const FB_PAGE_ID = process.env.FB_PAGE_ID || "61570591035166";
export const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v22.0"}`;
const ID_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]{4,12}$/;

export const validId = (id) => typeof id === "string" && ID_RE.test(id);

function key(purpose) {
  const secret = process.env.BLOB_READ_WRITE_TOKEN || process.env.REVIEW_SIGNING_SECRET;
  if (!secret) throw new Error("No signing secret (BLOB_READ_WRITE_TOKEN) set");
  return crypto.createHmac("sha256", secret).update(`mm-reviews:${purpose}`).digest();
}

export function sign(purpose, value) {
  return crypto.createHmac("sha256", key(purpose)).update(String(value)).digest("base64url").slice(0, 32);
}

export function verify(purpose, value, sig) {
  if (typeof sig !== "string" || !sig) return false;
  const want = Buffer.from(sign(purpose, value));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

export const inboxUrl = () => `${SITE}/api/review-approve?inbox=1&sig=${sign("inbox", "all")}`;
export const approveUrl = (id) => `${SITE}/api/review-approve?id=${encodeURIComponent(id)}&sig=${sign("approve", id)}`;

async function readJson(pathname) {
  try {
    const r = await get(pathname, { access: "private", useCache: false });
    if (!r || !r.stream) return null;
    const text = await new Response(r.stream).text();
    return JSON.parse(text);
  } catch (e) {
    if (e && (e.name === "BlobNotFoundError" || /not.?found/i.test(String(e.message)))) return null;
    throw e;
  }
}

async function writeJson(pathname, data) {
  await put(pathname, JSON.stringify(data, null, 2), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export const loadReview = (id) => readJson(`reviews/${id}.json`);
export const loadPublished = (id) => readJson(`reviews-published/${id}.json`);
export const savePublished = (row) => writeJson(`reviews-published/${row.id}.json`, row);
export const removePublished = (id) => del(`reviews-published/${id}.json`);

// The public face of a review: only what the client agreed may be shown.
export function publicRow(rec, extra = {}) {
  return {
    id: rec.id,
    date: String(rec.receivedAt || "").slice(0, 10),
    rating: rec.rating,
    review: rec.review,
    credit: rec.credit,
    project: rec.project || "",
    ...extra,
  };
}

export async function listPublished() {
  const rows = [];
  let cursor;
  do {
    const page = await list({ prefix: "reviews-published/", cursor, limit: 1000 });
    for (const b of page.blobs) {
      const row = await readJson(b.pathname);
      if (row && row.id && row.review && row.credit) {
        rows.push({ id: row.id, date: row.date, rating: row.rating, review: row.review, credit: row.credit, project: row.project, logo: row.logo || "" });
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

// ---- Facebook Page connection -------------------------------------------

function cipherKey() {
  return crypto.createHash("sha256").update(`${process.env.META_APP_SECRET || ""}|${process.env.BLOB_READ_WRITE_TOKEN || ""}`).digest();
}
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cipherKey(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}
function decrypt(blob) {
  const [iv, tag, enc] = String(blob).split(".").map((s) => Buffer.from(s, "base64url"));
  const d = crypto.createDecipheriv("aes-256-gcm", cipherKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

export const facebookConfigured = () => Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);

export async function saveFacebook({ pageId, pageName, token, connectedBy }) {
  await writeJson("settings/facebook.json", {
    pageId,
    pageName,
    token: encrypt(token),
    connectedBy: connectedBy || "",
    connectedAt: new Date().toISOString(),
  });
}

export async function loadFacebook() {
  if (!facebookConfigured()) return null;
  const s = await readJson("settings/facebook.json");
  if (!s || !s.token) return null;
  try {
    return { ...s, token: decrypt(s.token) };
  } catch {
    return null; // app secret changed: reconnect
  }
}

async function graph(path, params, method = "POST") {
  const body = new URLSearchParams(params);
  const url = method === "GET" ? `${GRAPH}${path}?${body}` : `${GRAPH}${path}`;
  const r = await fetch(url, method === "GET" ? {} : { method, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && j.error.message) || `Facebook ${r.status}`);
  return j;
}

export function facebookCaption(row) {
  const n = Math.max(1, Math.min(5, Number(row.rating) || 5));
  const first = String(row.credit || "").split(",")[0].trim().split(" ")[0];
  return `${"⭐".repeat(n)} "${row.review}"\n\n— ${row.credit}\n\nThank you, ${first}! It means a lot to our team.\n\nMore client reviews: ${SITE}/reviews/#${row.id}`;
}

export async function postToFacebook(row) {
  const fb = await loadFacebook();
  if (!fb) return { ok: false, error: "Facebook is not connected" };
  try {
    const j = await graph(`/${fb.pageId}/photos`, {
      url: `${SITE}/api/review-image?id=${encodeURIComponent(row.id)}&v=${Date.now()}`,
      caption: facebookCaption(row),
      published: "true",
      access_token: fb.token,
    });
    return { ok: true, postId: j.post_id || j.id, pageId: fb.pageId };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 300) };
  }
}

export async function deleteFacebookPost(postId) {
  const fb = await loadFacebook();
  if (!fb || !postId) return { ok: false, error: "Facebook is not connected" };
  try {
    await graph(`/${postId}`, { access_token: fb.token }, "DELETE");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 300) };
  }
}

export { graph };
