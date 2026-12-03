// 1080x1080 PNG of a review, used as the Facebook post image.
// Served only for PUBLISHED reviews, or with a signed preview link (the
// approve page), so unapproved words never leave the private store.

import { ImageResponse } from "@vercel/og";
import { LOGO_URI } from "./_logo.js";
import { validId, verify, loadPublished, loadReview, publicRow } from "./_reviews.js";

let fontCache = null;
async function fonts() {
  if (fontCache) return fontCache;
  const load = async (weight) => {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Sora:wght@${weight}`)).text();
    const src = (css.match(/src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/) || [])[1];
    if (!src) throw new Error("font url not found");
    return { name: "Sora", data: await (await fetch(src)).arrayBuffer(), weight, style: "normal" };
  };
  try {
    fontCache = await Promise.all([load(600), load(700)]);
  } catch (e) {
    console.error("review-image: font load failed, using default", e);
    fontCache = [];
  }
  return fontCache;
}

const star = (fill) => "data:image/svg+xml;base64," + Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${fill}" d="M12 2.2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.4l7.1-.6z"/></svg>`
).toString("base64");
const STAR_ON = star("#ffc531"), STAR_OFF = star("rgba(255,255,255,0.22)");

const h = (type, style, children) => ({ type, props: { style, children } });

function art(row) {
  const n = Math.max(1, Math.min(5, Number(row.rating) || 5));
  const text = String(row.review).trim();
  const size = text.length < 140 ? 50 : text.length < 260 ? 42 : text.length < 420 ? 34 : text.length < 700 ? 28 : 24;
  const shown = text.length > 900 ? text.slice(0, 897) + "…" : text;
  return h("div", {
    width: 1080, height: 1080, display: "flex", flexDirection: "column", padding: "84px 90px 96px", position: "relative",
    backgroundColor: "#050b1f", backgroundImage: "radial-gradient(circle at 0% 0%, #13235a 0%, #0a1430 45%, #050b1f 100%)",
    color: "#eef1fb", fontFamily: "Sora",
  }, [
    h("div", { display: "flex", justifyContent: "space-between", alignItems: "center" }, [
      h("div", { display: "flex", alignItems: "center", gap: 14, fontSize: 32, fontWeight: 700 }, [
        { type: "img", props: { src: LOGO_URI, width: 74, height: 55, style: { width: 74, height: 55 } } },
        h("span", {}, "Mindful Measures"),
      ]),
      h("div", { display: "flex", gap: 8 }, [1, 2, 3, 4, 5].map((i) => ({
        type: "img", props: { src: i <= n ? STAR_ON : STAR_OFF, width: 44, height: 44, style: { width: 44, height: 44 } },
      }))),
    ]),
    h("div", { flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }, [
      h("div", { fontSize: 150, lineHeight: 0.8, fontWeight: 700, color: "#6c30fc", marginBottom: 10 }, "“"),
      h("div", { fontSize: size, lineHeight: 1.35, fontWeight: 600, letterSpacing: -0.3 }, shown),
    ]),
    h("div", { display: "flex", flexDirection: "column" }, [
      h("div", { fontSize: 34, fontWeight: 700 }, row.credit),
      ...(row.project ? [h("div", { fontSize: 26, color: "#a6aecb", marginTop: 6, fontWeight: 600 }, row.project)] : []),
    ]),
    h("div", {
      position: "absolute", left: 0, right: 0, bottom: 0, height: 18, display: "flex",
      backgroundImage: "linear-gradient(90deg, #10af98, #6c30fc 55%, #e000f2)",
    }, []),
  ]);
}

export default async function handler(req, res) {
  const url = new URL(req.url, "https://mindfulmeasuresinc.com");
  const id = url.searchParams.get("id");
  if (!validId(id)) return res.status(404).end();
  let row = await loadPublished(id);
  if (!row && verify("preview", id, url.searchParams.get("preview"))) {
    const rec = await loadReview(id);
    if (rec && (rec.permissions || []).includes("publish")) row = publicRow(rec);
  }
  if (!row) return res.status(404).end();
  try {
    const img = new ImageResponse(art(row), { width: 1080, height: 1080, fonts: await fonts() });
    const buf = Buffer.from(await img.arrayBuffer());
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=300");
    return res.status(200).send(buf);
  } catch (e) {
    console.error("review-image: render failed", e);
    return res.status(500).end();
  }
}
