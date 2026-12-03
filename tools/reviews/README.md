# Client reviews

How a review gets from a client to the website and Facebook.

1. **Client writes it** at https://mindfulmeasuresinc.com/review (QR card, texted link or email).
   `/api/review` saves it privately (Blob store, `reviews/<id>.json`), emails the team inbox
   (`INTAKE_TO`) and emails the client a copy. Nothing is published automatically.
2. **Reginald reviews it.** The team email has **Review & approve** (when the client ticked
   "Publish my review…") and **All reviews** (a private list of every review: waiting,
   published, private). Both open `/api/review-approve` with a signed link; opening a link never
   changes anything.
3. **Approve and publish.** On the review's page, show the client how it will look, then press
   **Approve and publish**. It goes on https://mindfulmeasuresinc.com/reviews (stored as
   `reviews-published/<id>.json`, served by `/api/reviews`) and, if Facebook is connected and
   ticked, posts the review image (`/api/review-image`) with a caption to the Mindful Measures
   Inc Page. **Unpublish** on the same page removes both.

## Connecting Facebook (once)

1. In a Meta developer app Reginald owns: add the use case for managing a Page (permissions
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`), add
   `https://mindfulmeasuresinc.com/api/facebook-callback` under Facebook Login → Valid OAuth
   Redirect URIs (press **Save Changes**), and `mindfulmeasuresinc.com` under App domains.
2. In Vercel (project mindful-measures-site, Production): `META_APP_ID` and `META_APP_SECRET`,
   then redeploy.
3. Open **All reviews** → **Connect Facebook**, log in as yourself and tick **Mindful Measures
   Inc**. The Page token is stored encrypted in the private Blob store. It stops working if the
   app is removed from the Page or the Facebook password changes: connect again.

Optional env: `FB_PAGE_ID` (defaults to the Mindful Measures Inc Page), `SITE_URL`,
`META_GRAPH_VERSION`. Links are signed with `BLOB_READ_WRITE_TOKEN`; rotating that token
invalidates old email links (use **All reviews** from a newer email).

## By hand

`reviews/approved.json` is still read by /reviews, for a review added by hand.
`python tools/reviews/make_post.py <id>` makes a 1080×1080 image + caption for an entry in that file.

Rules: publish words exactly as written; publish by permission, never by star rating; no rewards
for reviews; a client can withdraw permission at any time (press Unpublish).
