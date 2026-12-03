# Client reviews

How a review gets from a client to the website and Facebook.

1. **Client writes it** at https://mindfulmeasuresinc.com/review (QR card, texted link or email).
   `/api/review` saves it privately (Blob store, `reviews/<id>.json`), emails the team
   inbox, and emails the client a copy. Nothing is published automatically.
2. **Check permission.** Only a review whose email says *"may publish"* (the client ticked
   "Publish my review…") can go public. Show the client how it will look first.
3. **Publish on the website.** Add it to `reviews/approved.json` (ask Claude: "publish
   review <id>"), then merge/deploy. It appears at https://mindfulmeasuresinc.com/reviews.

   ```json
   {
     "id": "2026-12-03-ab12cd",
     "date": "2026-12-03",
     "rating": 5,
     "review": "Their exact words, unchanged.",
     "credit": "Jordan Vale, Executive Director, Kestrel Holdings",
     "project": "Website and training platform",
     "logo": "/assets/clients/kestrel.png"
   }
   ```
   `logo` only if they ticked the logo permission; leave it out otherwise.
4. **Share on Facebook.** `python tools/reviews/make_post.py <id>` makes a 1080×1080 image
   and a caption in `tools/reviews/out/` (not committed). Post it to the Mindful Measures Inc
   Page yourself. Every card on /reviews also has a Share button.

Rules: publish words exactly as written; publish by permission, never by star rating (do
not leave out low-rated reviews that have permission); no rewards for reviews; a client
can withdraw permission at any time: remove the entry and the Facebook post.
