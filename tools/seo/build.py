"""Build the service, product and guide pages, the shared footer, sitemap.xml and robots.txt.

    python tools/seo/build.py

Each page is a fragment in tools/seo/pages/ (guides in tools/seo/pages/guides/). It starts with a
JSON block in an HTML comment (title, description, h1, FAQ and so on), followed by the page's own
sections. The script wraps every fragment in the shared head, nav, footer, project form and video
player, adds structured data (Organization, breadcrumbs, Service or Article, FAQ), and writes
<slug>/index.html. The footer is also written into the homepage and /executive-intelligence between
the "site-footer" markers, so every page carries the same links and address.

Plain Python 3, standard library only. The output is committed; Vercel serves it as static files.
"""
import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[2]
SRC = Path(__file__).resolve().parent / "pages"
SITE = "https://mindfulmeasuresinc.com"
TODAY = dt.date.today().isoformat()

ADDRESS = {
    "@type": "PostalAddress",
    "streetAddress": "4201 North 27th Street, Suite 500B",
    "addressLocality": "Milwaukee",
    "addressRegion": "WI",
    "postalCode": "53216",
    "addressCountry": "US",
}
ORG = {
    "@type": "ProfessionalService",
    "@id": f"{SITE}/#org",
    "name": "Mindful Measures",
    "legalName": "Mindful Measures, Incorporated",
    "alternateName": ["Mindful Measures Inc.", "Mindful Measures, Inc."],
    "url": f"{SITE}/",
    "logo": f"{SITE}/assets/img/monogram.jpg",
    "image": f"{SITE}/assets/img/hero.jpg",
    "description": (
        "Mindful Measures is a Milwaukee software company. We build custom software and platforms, "
        "websites, AI built into the business and owner command centers, and we produce product video. "
        "We run our own products too: REIGN, Milele Rose Childcare Management, Victoria LMS, the BES "
        "community platform and Curbside."
    ),
    "address": ADDRESS,
    "telephone": "+1-414-399-1592",
    "areaServed": [
        {"@type": "City", "name": "Milwaukee"},
        {"@type": "State", "name": "Wisconsin"},
        {"@type": "Country", "name": "United States"},
    ],
    "knowsAbout": [
        "Custom software development", "AI for small business", "AI agents and automation",
        "Website design", "Executive dashboards", "Product demo video", "Childcare management software",
        "Learning management systems", "Online community platforms",
    ],
    "sameAs": [
        "https://www.linkedin.com/company/mindful-measures-inc",
        "https://www.facebook.com/profile.php?id=61570591035166",
    ],
}

NAV = [
    ("/ai-for-small-business", "AI"),
    ("/custom-software-development", "Software"),
    ("/website-design", "Websites"),
    ("/product-video", "Video"),
    ("/guides", "Guides"),
]

FOOTER = """<footer class="foot">
  <div class="wrap">
    <div class="foot-map">
      <div>
        <a class="foot-brand" href="/"><img src="/assets/brand/mm-font.svg" alt="" width="36" height="27">Mindful Measures</a>
        <address>Mindful Measures, Incorporated<br>4201 North 27th Street, Suite 500B<br>Milwaukee, WI 53216<br><a href="tel:+14143991592">(414) 399-1592</a></address>
      </div>
      <div><b>Services</b><ul>
        <li><a href="/ai-for-small-business">AI for small business</a></li>
        <li><a href="/custom-software-development">Custom software</a></li>
        <li><a href="/website-design">Website design</a></li>
        <li><a href="/product-video">Product video</a></li>
        <li><a href="/executive-intelligence">Executive Intelligence</a></li>
      </ul></div>
      <div><b>Products</b><ul>
        <li><a href="https://reignos.com" target="_blank" rel="noopener">REIGN ↗</a></li>
        <li><a href="/milele-rose">Milele Rose Childcare Management</a></li>
        <li><a href="/victoria-lms">Victoria LMS</a></li>
        <li><a href="/bes-community-platform">BES community platform</a></li>
        <li><a href="/curbside">Curbside</a></li>
      </ul></div>
      <div><b>Company</b><ul>
        <li><a href="/">Home</a></li>
        <li><a href="/milwaukee">Milwaukee</a></li>
        <li><a href="/guides">Guides</a></li>
        <li><a href="/reviews/">Client reviews</a></li>
      </ul></div>
    </div>
    <div class="foot-in">
      <span>© <span id="yr">2026</span> Mindful Measures, Incorporated</span>
      <span>Built in Milwaukee, for our own companies first.</span>
    </div>
  </div>
</footer>"""

INTAKE = """<dialog id="intake" aria-labelledby="intake-title">
  <form class="intake" novalidate>
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <div class="intake-head">
      <p class="eyebrow">Start a project</p>
      <h2 id="intake-title">Let's build yours.</h2>
      <ol class="dots" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
    </div>
    <fieldset class="step" data-step="1">
      <legend>What can we help with?</legend>
      <p class="hint">Choose everything that applies.</p>
      <div class="chips">
        <label class="chip"><input type="checkbox" name="needs" value="Website design and build"><span>Website design and build</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="Custom platform"><span>Custom platform</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="Personal command center"><span>Personal command center</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="Production video"><span>Production video</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="AI assistant or automation"><span>AI assistant or automation</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="REIGN demo"><span>REIGN demo</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="Milele Rose, BES, Victoria LMS or Curbside"><span>Milele Rose, BES, Victoria LMS or Curbside</span></label>
        <label class="chip"><input type="checkbox" name="needs" value="Something else"><span>Something else</span></label>
      </div>
    </fieldset>
    <fieldset class="step" data-step="2" hidden>
      <legend>Tell us about it</legend>
      <label class="field"><span>What are you trying to run, fix or show? *</span>
        <textarea name="details" rows="5" maxlength="4000" placeholder="A few sentences is plenty: who it's for, what's not working today, what success looks like."></textarea></label>
      <div class="two">
        <label class="field"><span>Timeline</span>
          <select name="timeline"><option value="">Choose one</option><option>As soon as possible</option><option>Within 1 to 3 months</option><option>Within 3 to 6 months</option><option>Just exploring</option></select></label>
        <label class="field"><span>Budget range</span>
          <select name="budget"><option value="">Choose one</option><option>Under $5,000</option><option>$5,000 to $15,000</option><option>$15,000 to $50,000</option><option>Over $50,000</option><option>Not sure yet</option></select></label>
      </div>
      <label class="field"><span>Current website or link (optional)</span>
        <input name="link" type="text" maxlength="300" placeholder="yourbusiness.com"></label>
    </fieldset>
    <fieldset class="step" data-step="3" hidden>
      <legend>How do we reach you?</legend>
      <div class="two">
        <label class="field"><span>Your name *</span><input name="name" type="text" autocomplete="name" maxlength="120"></label>
        <label class="field"><span>Organization</span><input name="organization" type="text" autocomplete="organization" maxlength="160"></label>
      </div>
      <div class="two">
        <label class="field"><span>Email *</span><input name="email" type="email" autocomplete="email" maxlength="200"></label>
        <label class="field"><span>Phone</span><input name="phone" type="tel" autocomplete="tel" maxlength="40"></label>
      </div>
      <div class="field"><span>Best way to reach you</span>
        <div class="radios">
          <label><input type="radio" name="contactBy" value="Email" checked> Email</label>
          <label><input type="radio" name="contactBy" value="Phone call"> Phone call</label>
          <label><input type="radio" name="contactBy" value="Text message"> Text message</label>
        </div>
      </div>
      <div class="two">
        <label class="field"><span>How did you hear about us? (optional)</span>
          <select name="heardAbout"><option value="">Choose one</option><option>LinkedIn</option><option>Google or Bing search</option><option>Referred by someone</option><option>Email</option><option>Event or meeting</option><option>Other</option></select></label>
        <label class="field"><span>Who referred you, or where? (optional)</span><input name="heardFrom" type="text" maxlength="200" placeholder="A name, a post, an event…"></label>
      </div>
      <label class="hp" aria-hidden="true">Leave this empty<input name="website" type="text" tabindex="-1" autocomplete="off"></label>
    </fieldset>
    <div class="step done" data-step="4" hidden>
      <div class="done-mark" aria-hidden="true">✓</div>
      <h3>Thanks<span data-first></span>. We've got it.</h3>
      <p>Your request is with our team and we'll reach out soon. A confirmation is on its way to your inbox.</p>
      <button type="button" class="btn" data-close>Done</button>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="intake-nav">
      <button type="button" class="btn btn-ghost" data-back hidden>Back</button>
      <button type="button" class="btn" data-next>Next</button>
    </div>
  </form>
</dialog>

<dialog id="player" aria-label="Video player">
  <div class="player-in">
    <button class="close" aria-label="Close video">×</button>
    <video controls playsinline preload="none"></video>
  </div>
</dialog>"""

# Pages that are not built here but can be offered under "Related".
EXTRA = {
    "executive-intelligence": {
        "slug": "executive-intelligence", "kind": "Service", "short": "Executive Intelligence",
        "blurb": "An AI chief of staff and command center for owners of several companies. It runs our founder's own companies every day.",
    },
}

META_RE = re.compile(r"\A\s*<!--meta\s*(\{.*?\})\s*-->\s*", re.S)


def text(s):
    """Plain text from a bit of HTML, for titles and structured data."""
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s))).strip()


def attr(s):
    return html.escape(s, quote=True)


def load():
    pages = []
    for f in sorted(SRC.rglob("*.html")):
        raw = f.read_text(encoding="utf-8")
        m = META_RE.match(raw)
        if not m:
            raise SystemExit(f"{f}: missing <!--meta {{...}} --> block")
        meta = json.loads(m.group(1))
        rel = f.relative_to(SRC).with_suffix("").as_posix()
        meta["slug"] = rel[:-len("/index")] if rel.endswith("/index") else rel
        meta["body"] = raw[m.end():]
        pages.append(meta)
    return pages


def crumbs(p, by_slug):
    trail = [("/", "Home")]
    parts = p["slug"].split("/")
    for i in range(1, len(parts)):
        parent = "/".join(parts[:i])
        trail.append((f"/{parent}", by_slug[parent]["short"]))
    trail.append((f"/{p['slug']}", p["short"]))
    return trail


def schema(p, trail):
    url = f"{SITE}/{p['slug']}"
    graph = [ORG]
    page = {
        "@type": "WebPage", "@id": f"{url}#page", "url": url, "name": p["title"],
        "description": p["description"], "isPartOf": {"@id": f"{SITE}/#site"},
        "about": {"@id": f"{SITE}/#org"}, "inLanguage": "en-US",
        "breadcrumb": {"@id": f"{url}#crumbs"},
    }
    graph.append(page)
    graph.append({
        "@type": "BreadcrumbList", "@id": f"{url}#crumbs",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": f"{SITE}{href}" if href != "/" else f"{SITE}/"}
            for i, (href, name) in enumerate(trail)
        ],
    })
    kind = p.get("schema", "WebPage")
    if kind == "Service":
        graph.append({
            "@type": "Service", "@id": f"{url}#service", "name": p["service"],
            "serviceType": p.get("serviceType", p["service"]), "description": p["description"],
            "provider": {"@id": f"{SITE}/#org"}, "url": url,
            "areaServed": ORG["areaServed"],
        })
    elif kind == "Article":
        graph.append({
            "@type": "Article", "@id": f"{url}#article", "headline": text(p["h1"]),
            "description": p["description"], "author": {"@id": f"{SITE}/#org"},
            "publisher": {"@id": f"{SITE}/#org"}, "datePublished": p.get("published", TODAY),
            "dateModified": p.get("updated", p.get("published", TODAY)), "mainEntityOfPage": {"@id": f"{url}#page"},
            "image": f"{SITE}{p['og_image']}",
        })
    if p.get("faq"):
        graph.append({
            "@type": "FAQPage", "@id": f"{url}#faq",
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": text(a)}}
                for q, a in p["faq"]
            ],
        })
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1)


def head(title, description, url, og_image, ld, extra_css=""):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{attr(description)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{attr(title)}">
<meta property="og:description" content="{attr(description)}">
<meta property="og:image" content="{SITE}{og_image}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mindful Measures">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#050b1f">
<link rel="icon" href="/assets/brand/mm-font.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Sora:wght@500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/assets/pages.css">{extra_css}
<script type="application/ld+json">
{ld}
</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>"""


def nav(current):
    links = "\n".join(
        f'      <a href="{href}"{" aria-current=\"page\"" if href == current else ""}>{label}</a>' for href, label in NAV
    )
    return f"""<header class="nav" id="top">
  <div class="wrap nav-in">
    <a href="/" class="brand" aria-label="Mindful Measures home">
      <img src="/assets/brand/mm-font.svg" alt="" width="40" height="30">
      <span>Mindful Measures</span>
    </a>
    <nav class="links" aria-label="Main">
{links}
    </nav>
    <button class="btn btn-sm" data-intake>Start a project</button>
  </div>
</header>"""


def render(p, by_slug):
    url = f"{SITE}/{p['slug']}"
    trail = crumbs(p, by_slug)
    crumb_html = "".join(
        f'<li><a href="{href}">{html.escape(name)}</a></li>' if i < len(trail) - 1 else f'<li aria-current="page">{html.escape(name)}</li>'
        for i, (href, name) in enumerate(trail)
    )
    need = p.get("need", "")
    cta = p.get("cta", "Start a project")
    second = p.get("second")
    second_html = f'<a class="btn btn-ghost" href="{second[1]}">{html.escape(second[0])}</a>' if second else ""
    media = p.get("hero_media", "")
    hero_cls = "p-hero-in" if media else "p-hero-in solo"
    faq_html = ""
    if p.get("faq"):
        items = "".join(
            f'<details><summary>{html.escape(q)}</summary><div class="a">{a}</div></details>' for q, a in p["faq"]
        )
        faq_html = f"""
  <section class="band-alt" id="questions">
    <div class="wrap">
      <p class="eyebrow">Questions people ask</p>
      <h2>{html.escape(p.get("faq_title", "Straight answers"))}</h2>
      <div class="faq">{items}</div>
    </div>
  </section>"""
    rel_html = ""
    if p.get("related"):
        tiles = []
        for s in p["related"]:
            r = EXTRA.get(s) or by_slug.get(s)
            if not r:
                raise SystemExit(f"/{p['slug']}: related page {s!r} does not exist")
            tiles.append(
                f'<a class="tile" href="/{r["slug"]}"><span class="num">{html.escape(r.get("kind", "Page"))}</span>'
                f'<h3>{html.escape(r["short"])}</h3>'
                f'<p>{html.escape(r["blurb"])}</p><span class="go">Read more →</span></a>'
            )
        rel_html = f"""
  <section>
    <div class="wrap">
      <p class="eyebrow">Keep reading</p>
      <h2>Related</h2>
      <div class="tiles">{"".join(tiles)}</div>
    </div>
  </section>"""
    nav_current = "/" + p["slug"].split("/")[0]
    return f"""{head(p["title"], p["description"], url, p["og_image"], schema(p, trail))}
<body class="page" data-page="{attr(p["slug"])}">

{nav(nav_current)}

<main>
  <section class="p-hero">
    <div class="wrap">
      <nav class="crumbs" aria-label="Breadcrumb"><ol>{crumb_html}</ol></nav>
      <div class="{hero_cls}">
        <div>
          <p class="eyebrow">{p["eyebrow"]}</p>
          <h1>{p["h1"]}</h1>
          <p class="lead">{p["lead"]}</p>
          <div class="cta-row">
            <button class="btn" data-intake="{attr(need)}">{html.escape(cta)}</button>
            {second_html}
          </div>
        </div>
        {media}
      </div>
    </div>
  </section>
{p["body"].rstrip()}
{faq_html}
{rel_html}
  <section class="p-cta">
    <div class="wrap">
      <img src="/assets/brand/mm-font.svg" alt="" width="64" height="48">
      <h2 style="margin-top:18px">{p.get("close_title", "Let's build yours.")}</h2>
      <p class="sub">{p.get("close_sub", "Tell us what you are trying to run, fix or show. It takes about two minutes, and we will come back with a plan.")}</p>
      <div class="cta-row"><button class="btn btn-lg" data-intake="{attr(need)}">{html.escape(cta)}</button></div>
    </div>
  </section>
</main>

{FOOTER}

{INTAKE}

<script src="/assets/site.js" defer></script>
</body>
</html>
"""


def put_footer(path):
    f = ROOT / path
    s = f.read_text(encoding="utf-8")
    new, n = re.subn(r"<!-- site-footer:start -->.*?<!-- site-footer:end -->",
                     f"<!-- site-footer:start -->\n{FOOTER}\n<!-- site-footer:end -->", s, flags=re.S)
    if n != 1:
        raise SystemExit(f"{path}: expected one site-footer block, found {n}")
    if new != s:
        f.write_text(new, encoding="utf-8", newline="\n")


def main():
    pages = load()
    by_slug = {p["slug"]: p for p in pages}
    for p in pages:
        out = ROOT / p["slug"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(render(p, by_slug), encoding="utf-8", newline="\n")
    for path in ("index.html", "executive-intelligence/index.html"):
        put_footer(path)

    urls = [("/", "1.0"), ("/executive-intelligence", "0.8"), ("/reviews/", "0.4")]
    urls += [(f"/{p['slug']}", p.get("priority", "0.7")) for p in pages]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, pr in urls:
        loc = SITE + (u if u != "/" else "/")
        sm.append(f"  <url><loc>{loc}</loc><lastmod>{TODAY}</lastmod><priority>{pr}</priority></url>")
    sm.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sm) + "\n", encoding="utf-8", newline="\n")
    (ROOT / "robots.txt").write_text(
        "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /tools/\n\n"
        f"Sitemap: {SITE}/sitemap.xml\n", encoding="utf-8", newline="\n")
    print(f"built {len(pages)} pages; sitemap has {len(urls)} URLs")
    for p in pages:
        t = len(p["title"])
        d = len(p["description"])
        flag = " <- title long" if t > 65 else ""
        flag += " <- description long" if d > 160 else ""
        print(f"  /{p['slug']}: title {t}, description {d}{flag}")


if __name__ == "__main__":
    main()
