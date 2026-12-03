"""Make a Facebook post (1080x1080 image + caption) for an APPROVED review.

Usage:  python tools/reviews/make_post.py <review-id>
Reads reviews/approved.json, so only reviews already approved for publishing
can be turned into a post. Writes tools/reviews/out/<id>.png and <id>.txt
(the caption). Nothing is posted: Reginald posts it to the Mindful Measures
Inc Facebook Page himself (or asks Claude to, with his OK).

Needs Google Chrome installed (renders the image headlessly).
"""
import html, json, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "tools", "reviews", "out")
LOGO = os.path.join(ROOT, "assets", "brand", "mm-font.svg")
CHROMES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    shutil.which("google-chrome") or "", shutil.which("chromium") or "",
]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    rid = sys.argv[1]
    rows = json.load(open(os.path.join(ROOT, "reviews", "approved.json"), encoding="utf-8"))
    r = next((x for x in rows if x.get("id") == rid), None)
    if not r:
        sys.exit(f"Review {rid} is not in reviews/approved.json (only approved reviews can be posted).")
    chrome = next((c for c in CHROMES if c and os.path.exists(c)), None)
    if not chrome:
        sys.exit("Google Chrome not found.")
    os.makedirs(OUT, exist_ok=True)

    text = r["review"].strip()
    size = 50 if len(text) < 140 else 42 if len(text) < 260 else 34 if len(text) < 420 else 28
    n = max(1, min(5, int(r.get("rating", 5))))
    logo_uri = "file:///" + LOGO.replace("\\", "/")
    page = f"""<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600&family=Sora:wght@600;700;800&display=swap" rel="stylesheet">
<style>
html,body{{margin:0;width:1080px;height:1080px;overflow:hidden}}
.c{{width:1080px;height:1080px;box-sizing:border-box;padding:84px 90px 96px;display:flex;flex-direction:column;position:relative;
 background:radial-gradient(120% 120% at 0% 0%,#13235a 0%,#0a1430 45%,#050b1f 100%);color:#eef1fb;font-family:Inter,sans-serif}}
.top{{display:flex;justify-content:space-between;align-items:center}}
.brand{{display:flex;align-items:center;gap:14px;font:700 32px Sora,sans-serif}}
.brand img{{width:74px}}
.stars{{color:#ffc531;font-size:44px;letter-spacing:6px}} .stars span{{color:rgba(255,255,255,.2)}}
.q{{flex:1;display:flex;align-items:center}}
blockquote{{margin:0;font:600 {size}px/1.35 Sora,sans-serif;letter-spacing:-.01em;white-space:pre-line}}
blockquote::before{{content:"\\201C";display:block;font:800 150px/.6 Sora,sans-serif;margin-bottom:26px;
 background:linear-gradient(90deg,#10af98,#6c30fc 55%,#e000f2);-webkit-background-clip:text;background-clip:text;color:transparent}}
.who b{{display:block;font:700 34px Sora,sans-serif}} .who small{{display:block;margin-top:6px;font:500 26px Inter,sans-serif;color:#a6aecb}}
.bar{{position:absolute;left:0;right:0;bottom:0;height:18px;background:linear-gradient(90deg,#10af98,#6c30fc 55%,#e000f2)}}
</style></head><body><div class="c">
<div class="top"><div class="brand"><img src="{logo_uri}" alt=""><span>Mindful Measures</span></div>
<div class="stars">{"★" * n}<span>{"★" * (5 - n)}</span></div></div>
<div class="q"><blockquote>{html.escape(text)}</blockquote></div>
<div class="who"><b>{html.escape(r["credit"])}</b>{f"<small>{html.escape(r['project'])}</small>" if r.get("project") else ""}</div>
<div class="bar"></div></div></body></html>"""
    src = os.path.join(OUT, f"{rid}.html")
    open(src, "w", encoding="utf-8").write(page)
    png = os.path.join(OUT, f"{rid}.png")
    subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                    "--window-size=1080,1080", "--virtual-time-budget=8000", f"--screenshot={png}",
                    "file:///" + src.replace("\\", "/")], check=True, capture_output=True)
    os.remove(src)

    first = r["credit"].split(",")[0].strip().split(" ")[0]
    caption = (f"{'⭐' * n} \"{text}\"\n\n— {r['credit']}\n\n"
               f"Thank you, {first}! It means a lot to our team.\n\n"
               "Read more client reviews: https://mindfulmeasuresinc.com/reviews\n"
               "#Milwaukee #SoftwareDevelopment #WebDesign")
    open(os.path.join(OUT, f"{rid}.txt"), "w", encoding="utf-8").write(caption)
    print(png)
    print(os.path.join(OUT, f"{rid}.txt"))


if __name__ == "__main__":
    main()
