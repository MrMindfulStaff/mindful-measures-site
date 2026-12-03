// Public list of APPROVED reviews for /reviews. Only reviews Reginald
// approved (reviews-published/ in the private Blob store) are returned, and
// only the fields the client agreed may be shown.

import { listPublished } from "./_reviews.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false });
  }
  try {
    const rows = await listPublished();
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json(rows);
  } catch (e) {
    console.error("reviews: list failed", e);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json([]);
  }
}
