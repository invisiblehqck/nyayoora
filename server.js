const zlib = require("zlib");
const http = require("http");
const crypto = require("crypto");

const A = require("./lib/appointments");
const page = require("./lib/pages");
const mail = require("./lib/notify");
const Art = require("./lib/articles");

const PASS = process.env.ADMIN_PASSWORD || "";
const PORT = Number(process.env.PORT) || 3000;

const hash = (s) => crypto.createHash("sha256").update(s).digest();

const sessions = new Map();

const token = (r) =>
  (String(r.headers.cookie || "").match(/(?:^|; )sid=([a-f0-9]{64})/) || [])[1];

const isAdmin = (r) => (sessions.get(token(r)) || 0) > Date.now();

const cookie = (r, v, age) =>
  `sid=${v}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${age}${/^(localhost|127\.0\.0\.1)(:|$)/.test(r.headers.host || "") ? "" : "; Secure"}`;

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-src https://maps.google.com https://www.google.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

const hits = new Map();

const recent = (k) => (hits.get(k) || []).filter((t) => Date.now() - t < 9e5);

const hit = (k, max) => {
  const a = recent(k);
  a.push(Date.now());
  hits.set(k, a.slice(-max - 1));
  return a.length > max;
};

setInterval(() => {
  for (const k of hits.keys()) {
    if (!recent(k).length) hits.delete(k);
  }
}, 9e5).unref();

const server = http.createServer(async (req, res) => {
  const send = (code, body, h = {}) => {
    let out = typeof body === "string" ? body : JSON.stringify(body);

    const head = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": CSP,
      ...h,
    };

    if (req.headers["x-forwarded-proto"] === "https") {
      head["Strict-Transport-Security"] = "max-age=31536000";
    }

    if (
      head["Content-Type"].startsWith("text/html") &&
      /\bgzip\b/.test(req.headers["accept-encoding"] || "")
    ) {
      out = zlib.gzipSync(out);
      head["Content-Encoding"] = "gzip";
      head.Vary = "Accept-Encoding";
    }

    res.writeHead(code, head);
    res.end(out);
  };

  try {
    const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || "");

    if (!local) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    }

    if (req.url.startsWith("//")) {
      return send(404, { error: "Not found" });
    }

    const u = new URL(req.url, "http://x");
    const p = u.pathname;
    const m = req.method === "HEAD" ? "GET" : req.method;

    const forwarded = String(req.headers["x-forwarded-for"] || "");

    const ip =
      process.env.TRUST_PROXY && forwarded
        ? forwarded.split(",").pop().trim()
        : req.socket.remoteAddress;

    if (req.method === "HEAD") {
      req.method = "GET";
    }

    // Article cover images
    const cv = p.match(/^\/article-cover\/(\d{1,9})$/);

    if (cv && m === "GET") {
      const c = Art.cover(+cv[1]);

      if (!c) {
        return send(404, { error: "Not found" });
      }

      res.writeHead(200, {
        "Content-Type": c.cover_type,
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
      });

      return res.end(c.cover);
    }

    // SEO routes
    const site = (process.env.SITE_URL || "").replace(/\/$/, "");

    if (m === "GET" && p === "/robots.txt") {
      return send(
        200,
        "User-agent: *\nDisallow: /admin\nDisallow: /api/\n" +
          (site ? "Sitemap: " + site + "/sitemap.xml\n" : ""),
        { "Content-Type": "text/plain; charset=utf-8" },
      );
    }

    if (m === "GET" && p === "/sitemap.xml" && site) {
      const urls = [
        "/",
        "/book",
        "/privacy",
        "/terms",
        ...Art.published().map((a) => "/articles/" + a.id),
      ];

      return send(
        200,
        '<?xml version="1.0" encoding="UTF-8"?>' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          urls
            .map(
              (x) =>
                `<url><loc>${site.replace(/&/g, "&amp;").replace(/</g, "&lt;")}${x}</loc></url>`,
            )
            .join("") +
          "</urlset>",
        { "Content-Type": "application/xml; charset=utf-8" },
      );
    }

    // Website pages and public assets
    if (page(req, p, res, send) || res.writableEnded) {
      return;
    }

    // Public GET APIs
    if (m === "GET" && p.startsWith("/api/") && !p.startsWith("/api/admin")) {
      if (hit("r" + ip, 300)) {
        return send(429, { error: "Too many requests." });
      }

      if (p === "/api/config") {
        const { types, visits, contact, areas, minutes, daysAhead } = A.cfg();

        const t = Date.now() + 19800000;
        const iso = (n) => new Date(t + n * 864e5).toISOString().slice(0, 10);

        return send(200, {
          types,
          visits,
          contact,
          areas,
          minutes,
          today: iso(0),
          last: iso(daysAhead),
        });
      }

      if (p === "/api/days") {
        const mo = u.searchParams.get("month") || "";

        return send(
          200,
          /^\d{4}-\d\d$/.test(mo)
            ? Array.from(
                { length: 31 },
                (_, i) => mo + "-" + String(i + 1).padStart(2, "0"),
              ).filter((d) => A.slots(d).length)
            : [],
        );
      }

      if (p === "/api/slots") {
        return send(
          200,
          (u.searchParams.get("all") ? A.grid : A.slots)(
            u.searchParams.get("date") || "",
          ),
        );
      }
    }

    // Admin appointment routes
    const adm = p.match(
      /^\/api\/admin\/appointments(?:\/(\d{1,12})(?:\/(status|cancel|reschedule))?)?$/,
    );

    if (
      p.startsWith("/api/admin") &&
      p !== "/api/admin/login" &&
      !isAdmin(req)
    ) {
      return send(401, { error: "Please sign in." });
    }

    // Admin cross-origin protection
    const origin = req.headers.origin;

    if (
      p.startsWith("/api/admin") &&
      m !== "GET" &&
      origin &&
      origin.replace(/^https?:\/\//, "") !== req.headers.host
    ) {
      return send(403, { error: "Cross-site request refused." });
    }

    // Request body
    let b = {};

    if (m === "POST" || m === "PATCH" || m === "PUT") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) {
        return send(415, { error: "JSON only" });
      }

      let raw = "";

      for await (const x of req) {
        raw += x;

        if (
          Buffer.byteLength(raw) >
          (p.startsWith("/api/admin/articles") ? 3e6 : 5000)
        ) {
          return send(413, { error: "Too large" });
        }
      }

      try {
        b = JSON.parse(raw) || {};
      } catch {
        return send(400, { error: "Bad request" });
      }
    }

    // Public appointment booking
    if (m === "POST" && p === "/api/book") {
      if (hit("b" + ip, 10)) {
        return send(429, {
          error: "Too many requests. Please call instead.",
        });
      }

      const r = A.create(b);
      mail.kick();

      return send(201, r);
    }

    // Appointment lookup
    if (m === "POST" && p === "/api/lookup") {
      if (hit("l" + ip, 10)) {
        return send(429, { error: "Too many requests." });
      }

      return send(200, A.lookup(b.ref, b.phone));
    }

    // Admin login
    if (m === "POST" && p === "/api/admin/login") {
      if (PASS.length < 12) {
        return send(503, {
          error: "Set ADMIN_PASSWORD (12+ characters) on the server.",
        });
      }

      if (recent("a" + ip).length >= 10) {
        return send(429, {
          error: "Locked. Try again in 15 minutes.",
        });
      }

      if (!crypto.timingSafeEqual(hash(String(b.password || "")), hash(PASS))) {
        hit("a" + ip, 10);
        return send(401, { error: "Wrong password" });
      }

      const t = crypto.randomBytes(32).toString("hex");

      for (const [k, v] of sessions) {
        if (v < Date.now()) sessions.delete(k);
      }

      sessions.set(t, Date.now() + 288e5);

      return send(200, { ok: true }, { "Set-Cookie": cookie(req, t, 28800) });
    }

    // Admin logout
    if (m === "POST" && p === "/api/admin/logout") {
      sessions.delete(token(req));

      return send(200, { ok: true }, { "Set-Cookie": cookie(req, "", 0) });
    }

    // Admin dashboard statistics
    if (p === "/api/admin/stats" && m === "GET") {
      return send(200, A.stats());
    }

    // Admin availability settings
    if (p === "/api/admin/availability") {
      if (m === "GET") {
        return send(200, A.availability());
      }

      if (m === "PUT") {
        return send(200, A.saveAvailability(b));
      }
    }

    // Admin article management
    const am = p.match(/^\/api\/admin\/articles(?:\/(\d{1,9}))?$/);

    if (am) {
      const id = am[1] && +am[1];

      if (m === "GET" && !id) {
        return send(200, Art.list());
      }

      if (m === "POST" && !id) {
        return send(201, Art.save(b));
      }

      if (m === "PUT" && id) {
        return send(200, Art.save(b, id));
      }

      if (m === "DELETE" && id) {
        return send(200, Art.remove(id));
      }
    }

    // Admin appointment management
    if (adm) {
      const [, id, action] = adm;

      if (m === "GET" && !action) {
        return send(
          200,
          id
            ? {
                ...A.get(+id),
                notifications: mail.history(+id),
              }
            : A.list(),
        );
      }

      if (m === "PATCH" && action === "status") {
        if (!["Confirmed", "Completed"].includes(b.status)) {
          return send(400, {
            error: "Use this for Confirmed or Completed.",
          });
        }

        const r = A.change(+id, b.status);
        mail.kick();

        return send(200, {
          ...r,
          notifications: mail.history(+id),
        });
      }

      if (m === "POST" && action === "cancel") {
        const r = A.change(+id, "Cancelled");
        mail.kick();

        return send(200, {
          ...r,
          notifications: mail.history(+id),
        });
      }

      if (m === "POST" && action === "reschedule") {
        const r = A.change(+id, "Rescheduled", b);
        mail.kick();

        return send(200, {
          ...r,
          notifications: mail.history(+id),
        });
      }
    }

    // 404 HTML page
    if (
      m === "GET" &&
      !p.startsWith("/api/") &&
      /text\/html/.test(req.headers.accept || "")
    ) {
      return send(
        404,
        '<!doctype html><html lang="en"><meta charset="utf-8">' +
          '<meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<meta name="robots" content="noindex">' +
          "<title>Page not found | NYAYOORA</title>" +
          '<link rel="stylesheet" href="/css/system.css">' +
          '<main style="padding:var(--section) var(--gutter)">' +
          "<h1>Page not found</h1>" +
          "<p>This page does not exist or has moved.</p>" +
          '<a class="btn" href="/">Return to the home page</a>' +
          "</main></html>",
        { "Content-Type": "text/html; charset=utf-8" },
      );
    }

    return send(404, { error: "Not found" });
  } catch (e) {
    if (e instanceof A.Fail) {
      return send(e.code, { error: e.message });
    }

    console.error(e.code || e.name, e.message);

    return send(500, {
      error: "Something went wrong. Please call instead.",
    });
  }
});

// MilesWeb provides PORT through the hosting environment.
// Binding to 0.0.0.0 makes the application accessible to the host proxy.
server.listen(PORT, "0.0.0.0", () => {
  console.log(`NYAYOORA server running on port ${PORT}`);
});

server.on("error", (err) => {
  console.error("Server startup error:", err.message);
  process.exit(1);
});
