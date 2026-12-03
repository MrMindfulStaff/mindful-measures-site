// Start the one-time Facebook connection (signed link from the review desk).
// Sends Reginald to Facebook's own login/consent screen; he logs in himself.
// Needs META_APP_ID and META_APP_SECRET, and this redirect URI in the Meta
// app's Facebook Login settings: <SITE>/api/facebook-callback

import crypto from "node:crypto";
import { SITE, sign, verify, facebookConfigured } from "./_reviews.js";

export default async function handler(req, res) {
  const url = new URL(req.url, SITE);
  if (!verify("connect", "facebook", url.searchParams.get("sig"))) {
    return res.status(403).send("This link is not valid. Open Connect Facebook from the All reviews page.");
  }
  if (!facebookConfigured()) {
    return res.status(503).send("Facebook is not set up yet: META_APP_ID and META_APP_SECRET are missing in Vercel.");
  }
  const nonce = crypto.randomBytes(9).toString("base64url");
  const state = `${nonce}.${sign("fbstate", nonce)}`;
  const dialog = new URL(`https://www.facebook.com/${process.env.META_GRAPH_VERSION || "v22.0"}/dialog/oauth`);
  dialog.searchParams.set("client_id", process.env.META_APP_ID);
  dialog.searchParams.set("redirect_uri", `${SITE}/api/facebook-callback`);
  dialog.searchParams.set("state", state);
  dialog.searchParams.set("scope", "pages_show_list,pages_read_engagement,pages_manage_posts");
  res.setHeader("Cache-Control", "no-store");
  res.writeHead(302, { Location: dialog.toString() });
  return res.end();
}
