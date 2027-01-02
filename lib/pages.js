const path = require("path");
const fs = require("fs");
const zlib = require("zlib");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const articles = require("./article-pages");
const { cfg } = require("./appointments");

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
      })[c],
  );

function content(n) {
  try {
    const dir = process.env.CONTENT_DIR || "content";
    const file = path.resolve(ROOT, dir, n + ".json");

    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    console.error(n + ".json: " + e.message);
    return [];
  }
}

const faqHtml = () => {
  let n = 0;

  return content("faq")
    .map(
      (g) =>
        `<h3 class="faq-cat">${esc(g.category)}</h3>` +
        g.items
          .map(([q, a]) => {
            const i = n++;

            return `<div class="qa"><h4><button type="button" id="q${i}" aria-expanded="true" aria-controls="a${i}">${esc(q)}</button></h4><div id="a${i}" role="region" aria-labelledby="q${i}"><p>${esc(a)}</p></div></div>`;
          })
          .join(""),
    )
    .join("");
};

const tel = (n) => `<a href="tel:+91${n.replace(/\D/g, "")}">+91 ${esc(n)}</a>`;

const mail = (e) => `<a href="mailto:${esc(e)}">${esc(e)}</a>`;

const out = (u, t, cl = "") =>
  `<a ${cl}href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`;

function actions(k) {
  return `<p class="actions"><a class="btn btn--gold" href="tel:+91${k.phones[0].replace(/\D/g, "")}">Call now</a> <a class="btn btn--ghost" href="mailto:${esc(k.emails[0])}">Email</a> ${
    /^\d{12}$/.test(k.whatsapp)
      ? out(
          "https://wa.me/" + k.whatsapp,
          "WhatsApp",
          'class="btn btn--ghost" ',
        )
      : ""
  } <a class="btn btn--ghost" href="/#book">Request appointment</a></p>`;
}

function contactHtml() {
  const c = cfg();
  const k = c.chamber;

  return `<p class="who">${esc(k.name)}</p>${actions(k)}<dl class="ledger">${[
    ...k.courts.map((x) => [esc(x.name), "Chamber No. " + esc(x.number)]),
    ["Office", esc(k.address) + "<br>" + out(k.map, "Open in Maps")],
    ["Telephone", k.phones.map(tel).join("<br>")],
    ["Email", k.emails.map(mail).join("<br>")],
    ["Office timings", esc(k.hours)],
    [
      "Consultation",
      c.types.map(esc).join(" and ") + ", by appointment request",
    ],
    [
      "Elsewhere",
      Object.entries(k.social)
        .map(([t, u]) => out(u, t))
        .join(" · "),
    ],
  ]
    .map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`)
    .join("")}</dl>`;
}

function footerContact() {
  const k = cfg().chamber;

  return `<div><h3>Chambers and office</h3><address>${k.courts
    .map((x) => `Chamber No. ${esc(x.number)}, ${esc(x.name)}`)
    .join("<br>")}<br><br>${esc(k.address)}<br>${out(
    k.map,
    "View on map",
  )}</address></div><div><h3>Contact</h3><address>${k.phones
    .map(tel)
    .join("<br>")}<br>${k.emails
    .map(mail)
    .join("<br>")}<br><br>${esc(k.hours)}</address></div>`;
}

function bookSide() {
  const k = cfg().chamber;

  return `<div class="book-intro2"><p class="eyebrow">Appointment request</p><h2 id="book-h">Let’s Discuss Your Legal Concerns.</h2><p>Choose how you would like to consult, the area of your matter and a convenient time. The chamber reviews each request and confirms it by phone or email.</p><ul><li>Confidential and respectful communication.</li><li>Clear consultation process.</li><li>Appointment requests reviewed before confirmation.</li></ul><p class="ref">A request does not create an advocate-client relationship. Please do not type confidential documents into the form.</p><h3>Prefer to call?</h3><p>${k.phones
    .map(tel)
    .join("<br>")}</p><p>${esc(k.hours)}</p></div>`;
}

const pages = {
  "/privacy": "privacy.html",
  "/terms": "terms.html",
  "/": "index.html",
  "/book": "book.html",
  "/admin": "admin.html",
};

const TYPES = {
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const files = new Map();

// Only approved public folders and extensions are served.
function asset(req, p, res) {
  const m = p.match(
    /^\/(?:(?:css|js)\/)?[\w-]+(?:\.min)?\.(css|js|jpg|png|webp)$/,
  );

  if (!m) return false;

  const assetFile = path.join(ROOT, "public", p.slice(1));

  if (!fs.existsSync(assetFile)) return false;

  const at = fs.statSync(assetFile).mtimeMs;

  let f = files.get(p);

  if (!f || f.at !== at) {
    const raw = fs.readFileSync(assetFile);

    files.set(
      p,
      (f = {
        at,
        raw,
        gz: /^(css|js)$/.test(m[1]) ? zlib.gzipSync(raw) : null,
        tag:
          '"' +
          crypto.createHash("sha1").update(raw).digest("hex").slice(0, 16) +
          '"',
      }),
    );
  }

  const zip = f.gz && /\bgzip\b/.test(req.headers["accept-encoding"] || "");

  const head = {
    "Content-Type": TYPES[m[1]],
    "Cache-Control": /^(jpg|png|webp)$/.test(m[1])
      ? "public, max-age=604800"
      : "no-cache",
    ETag: f.tag,
    Vary: "Accept-Encoding",
    "X-Content-Type-Options": "nosniff",
  };

  if (req.headers["if-none-match"] === f.tag) {
    res.writeHead(304, head);
    res.end();
    return true;
  }

  if (zip) head["Content-Encoding"] = "gzip";

  res.writeHead(200, head);
  res.end(zip ? f.gz : f.raw);

  return true;
}

function galleryHtml() {
  const g = content("gallery");
  const l = (g.gallery || []).filter((x) => x.show);

  const cats = [
    "Court Visits",
    "Professional Portraits",
    "Chamber & Office",
    "Legal Community",
    "Conferences & Events",
    "Professional Journey",
  ].filter((c) => l.some((x) => x.categories.includes(c)));

  return `<div class="cats" role="group" aria-label="Filter photographs">${[
    "All",
    ...cats,
  ]
    .map(
      (c, i) =>
        `<button type="button" aria-pressed="${!i}" data-cat="${i ? esc(c) : ""}">${esc(c)}</button>`,
    )
    .join("")}</div><ul class="masonry">${l
    .map(
      (x) =>
        `<li data-cats="${esc(x.categories.join("|"))}"><a href="/ph-${esc(x.id)}.webp"><img src="/ph-${esc(x.id)}-s.webp" width="${+x.width}" height="${+x.height}" loading="lazy" decoding="async" alt="${esc(x.alt)}"><span>${esc(x.caption)}</span></a></li>`,
    )
    .join("")}</ul>`;
}

const HEAD = `<link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/brand-touch.png"><meta name="theme-color" content="#111110"><script src="/js/flag.js"></script><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=DM+Sans:opsz,wght@9..40,400;9..40,600&family=IBM+Plex+Mono&display=swap"><link rel="stylesheet" href="/css/system.css">`;

const DESC = {
  "/": "NYAYOORA: Rashmi Gupta, Advocate, Delhi. Practice areas, chamber details and appointment requests.",
  "/book":
    "Request an appointment with Rashmi Gupta, Advocate. Requests are confirmed by phone or email.",
  "/privacy": "How NYAYOORA handles the information you submit.",
  "/terms": "Terms of use for the NYAYOORA website.",
};

function social(p) {
  const site = (process.env.SITE_URL || "").replace(/\/$/, "");
  const d = DESC[p];

  if (!d) return "";

  return (
    (p === "/" ? "" : `<meta name="description" content="${esc(d)}">`) +
    `<meta property="og:type" content="website"><meta property="og:site_name" content="NYAYOORA"><meta property="og:title" content="NYAYOORA | Rashmi Gupta, Advocate"><meta property="og:description" content="${esc(d)}">` +
    (site
      ? `<link rel="canonical" href="${esc(site + p)}"><meta property="og:url" content="${esc(site + p)}"><meta property="og:image" content="${esc(site)}/brand-email.png">`
      : "")
  );
}

module.exports = function page(req, p, res, send) {
  if (req.method === "GET" && asset(req, p, res)) {
    return true;
  }

  const art = p.match(/^\/articles\/(\d{1,9})$/);
  const artHtml = art && articles.page(+art[1]);

  if (req.method === "GET" && (pages[p] || artHtml)) {
    const htmlFile = pages[p] ? path.join(ROOT, "public", pages[p]) : null;

    const html = artHtml || fs.readFileSync(htmlFile, "utf8");

    return !send(
      200,
      html
        .replace(
          '<link rel="stylesheet" href="/css/system.css">',
          HEAD + social(p),
        )
        .replace(/<!--(header|footer|booking)-->/g, (_, n) =>
          fs.readFileSync(path.join(ROOT, "partials", n + ".html"), "utf8"),
        )
        .replace("<!--contact-->", contactHtml)
        .replace("<!--fc-->", footerContact)
        .replace("<!--bookside-->", bookSide)
        .replace("<!--gallery-->", galleryHtml)
        .replace("<!--faq-->", faqHtml)
        .replace("<!--insights-->", articles.section)
        .replace("<!--services-->", () =>
          cfg()
            .services.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`)
            .join(""),
        ),
      {
        "Content-Type": "text/html; charset=utf-8",
      },
    );
  }

  return false;
};
