// Facebook sends Reginald back here after he logs in. Exchanges the code for
// a long-lived token, finds the Mindful Measures Inc Page, and stores that
// Page's (non-expiring) token encrypted in the private Blob store. The token
// is never shown or logged.

import { esc } from "./_mail.js";
import { SITE, FB_PAGE_ID, GRAPH, verify, inboxUrl, saveFacebook, facebookConfigured } from "./_reviews.js";

function done(res, ok, msg) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(ok ? 200 : 400).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Facebook ${ok ? "connected" : "not connected"}</title><link rel="stylesheet" href="/styles.css">
<main style="padding:60px 0"><div class="wrap" style="max-width:640px"><h1>${ok ? "Facebook connected" : "Facebook not connected"}</h1>
<p style="color:var(--muted);margin-top:14px">${msg}</p><p style="margin-top:24px"><a class="btn" href="${esc(inboxUrl())}">Back to all reviews</a></p></div></main>`);
}

async function getJson(url) {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && j.error.message) || `Facebook ${r.status}`);
  return j;
}

export default async function handler(req, res) {
  if (!facebookConfigured()) return done(res, false, "META_APP_ID and META_APP_SECRET are not set in Vercel.");
  const url = new URL(req.url, SITE);
  const q = Object.fromEntries(url.searchParams);
  if (q.error) return done(res, false, `Facebook said: ${esc(q.error_description || q.error)}.`);
  const [nonce, sig] = String(q.state || "").split(".");
  if (!nonce || !verify("fbstate", nonce, sig)) return done(res, false, "The sign-in link expired. Start again from the All reviews page.");
  if (!q.code) return done(res, false, "Facebook did not return a code.");

  const id = process.env.META_APP_ID, secret = process.env.META_APP_SECRET;
  const redirect = `${SITE}/api/facebook-callback`;
  try {
    const short = await getJson(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri: redirect, code: q.code })}`);
    const long = await getJson(`${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: id, client_secret: secret, fb_exchange_token: short.access_token })}`);
    const me = await getJson(`${GRAPH}/me?${new URLSearchParams({ fields: "name", access_token: long.access_token })}`);
    let pages = [], next = `${GRAPH}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,tasks", limit: "100", access_token: long.access_token })}`;
    while (next) {
      const p = await getJson(next);
      pages = pages.concat(p.data || []);
      next = p.paging && p.paging.next;
    }
    const page = pages.find((p) => p.id === FB_PAGE_ID);
    if (!page) {
      return done(res, false, `The Facebook account ${esc(me.name || "")} did not give access to the Mindful Measures Inc Page. Start again and, when Facebook asks which Pages, tick <b>Mindful Measures Inc</b>.`);
    }
    if (page.tasks && !page.tasks.includes("CREATE_CONTENT")) {
      return done(res, false, "That account cannot post on the Mindful Measures Inc Page.");
    }
    await saveFacebook({ pageId: page.id, pageName: page.name, token: page.access_token, connectedBy: me.name || "" });
    return done(res, true, `Approved reviews will now post to <b>${esc(page.name)}</b>. You can disconnect any time in Facebook under Settings → Business integrations.`);
  } catch (e) {
    console.error("facebook-callback failed:", String(e.message || e).slice(0, 200));
    return done(res, false, `Facebook returned an error: ${esc(String(e.message || e).slice(0, 200))}`);
  }
}
