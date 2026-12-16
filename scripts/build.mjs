#!/usr/bin/env node
/* ============================================================
   Free Bengal Chronicle, Zero-Dependency Static Builder (v2.0)
   Generates standalone HTML pages (SEO + OpenGraph + JSON-LD + PWA),
   404.html, lessons/*.html, and sitemap.xml (20 URLs).
   Usage: node scripts/build.mjs
   ============================================================ */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "lessons");
const SITE_URL = process.env.SITE_URL || "https://tbahsan.github.io/FreeBengalChronicle";

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data/lessons.js"), "utf8"), ctx);
const LESSONS = ctx.window.LESSONS || [];

if (!LESSONS.length) {
  console.error("No lessons found in data/lessons.js");
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const sitemapUrls = [
  `${SITE_URL}/`,
  `${SITE_URL}/reference.html`,
  `${SITE_URL}/syllabus.html`,
  `${SITE_URL}/progress.html`,
  `${SITE_URL}/sources.html`,
  `${SITE_URL}/themes.html`,
  `${SITE_URL}/atlas.html`,
  `${SITE_URL}/people.html`,
  `${SITE_URL}/glossary.html`,
  `${SITE_URL}/timeline.html`,
  `${SITE_URL}/inquiries.html`,
];

const extraPages = [
  { file: "syllabus.html", page: "syllabus", title: "Custom Printable PDF Syllabus & Teacher's Guide · Free Bengal Chronicle", desc: "Build and print a customized bilingual PDF syllabus, reader packet, quiz worksheet, and teacher's guide from Modules 01–09." },
  { file: "progress.html", page: "progress", title: "My Study Desk & JSON Backup · Free Bengal Chronicle", desc: "Resume reading where you left off, manage bookmarks, study notes, quiz scores, and export/import portable JSON backups." },
  { file: "sources.html", page: "sources", title: "Primary Source Reading Room · Free Bengal Chronicle", desc: "Annotated historical excerpts paired side-by-side with what each author got wrong or left out." },
  { file: "themes.html", page: "themes", title: "Women, Indigenous, West Bengal, Culture & Rivers · Free Bengal Chronicle", desc: "Five deep thematic companions covering women's history, indigenous & Dalit voices, West Bengal vs. Bangladesh, script/craft, and river ecology." },
  { file: "atlas.html", page: "atlas", title: "Interactive Historical Atlas & Map Slider · Free Bengal Chronicle", desc: "Compare João de Barros (1550), James Rennell (1776), 1905 Partition, 1947 Radcliffe, 1971 Sectors SVG, and modern satellite views." },
  { file: "people.html", page: "people", title: "Key Biographical Profiles (36) · Free Bengal Chronicle", desc: "Concise bilingual profiles of 36 major historical figures across Bengal & Bangladesh with competing legacy notes." },
  { file: "glossary.html", page: "glossary", title: "Expanded History Glossary (64 Terms) · Free Bengal Chronicle", desc: "Searchable bilingual glossary of 64 essential Bengal & Bangladesh historical terms." },
  { file: "timeline.html", page: "timeline", title: "Cross-Era Master Timeline (50,000 BP to 2026) · Free Bengal Chronicle", desc: "Filterable bilingual timeline unifying politics, economy, culture, river shifts, and marginalized histories across 52 milestones." },
  { file: "inquiries.html", page: "inquiries", title: "Fact-Check & Evidence Bank (258 Inquiries) · Free Bengal Chronicle", desc: "240 + 18 cross-checked Bangla inquiries with counter-evidence, verified Dec 2026 tables (ASK, ICJ, Ganges Treaty), and 7 archival scan plates." },
];

const headMeta = (title, desc, canonical, prefix, ogType = "website", jsonLd = null) => `
  <meta name="theme-color" content="#123428" />
  <link rel="manifest" href="${prefix}manifest.webmanifest" />
  <link rel="icon" type="image/svg+xml" href="${prefix}assets/favicon.svg" />
  <link rel="shortcut icon" href="${prefix}assets/favicon.svg" />
  <meta name="description" content="${esc(desc)}" />
  <meta property="og:site_name" content="Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:type" content="${ogType}" />
  <meta name="twitter:card" content="summary" />
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : ""}
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ""}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,700;1,9..144,500&family=Hind+Siliguri:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,400&family=Noto+Serif+Bengali:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="${prefix}assets/styles.css" />`;

for (const ep of extraPages) {
  const canonical = `${SITE_URL}/${ep.file}`;
  const ld = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: ep.title,
    description: ep.desc,
    url: canonical,
    inLanguage: ["en", "bn"],
    isPartOf: { "@type": "Course", name: "Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত", url: `${SITE_URL}/` }
  };
  const html = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(ep.title)}</title>${headMeta(ep.title, ep.desc, canonical, "./", "website", ld)}
</head>
<body data-page="${ep.page}" data-prefix="./" data-lang="en">
  <a class="skip-link" href="#app">Skip to main content</a>
  <div class="mast-top" id="mastTop"></div>
  <header class="topbar" id="topbar"></header>
  <main id="app"></main>
  <footer class="site-foot" id="siteFoot"></footer>
  <div class="modal-bg" id="onboardModal" hidden></div>

  <script src="./data/site.js"></script>
  <script src="./data/lessons.js"></script>
  <script src="./data/encyclopedia.js"></script>
  <script src="./data/inquiries.js"></script>
  <script src="./data/inquiries-en.js"></script>
  <script src="./assets/inquiries-ui.js"></script>
  <script src="./assets/encyclopedia-ui.js"></script>
  <script src="./assets/app.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(ROOT, ep.file), html, "utf8");
  console.log(`Built ${ep.file}`);
}

for (const L of LESSONS) {
  const filename = `${L.slug}.html`;
  const url = `${SITE_URL}/lessons/${filename}`;
  sitemapUrls.push(url);

  const fallbackParas = (L.narrative.deepdive.en || [])
    .map((p) => `<p>${esc(p)}</p>`)
    .join("\n        ");

  const ld = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: `${L.num}. ${L.title.en}`,
    description: L.subtitle.en,
    url,
    inLanguage: ["en", "bn"],
    dateModified: L.lastVerified || "2026-12-15",
    license: "https://creativecommons.org/licenses/by-sa/4.0/",
    educationalLevel: "General / Undergraduate",
    author: { "@type": "Person", name: "Tasneem Bin Ahsan" }
  };

  const html = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(L.title.en)} · Free Bengal Chronicle / মুক্ত বাংলার ইতিবৃত্ত</title>${headMeta(`${L.title.en}, Free Bengal Chronicle`, L.subtitle.en, url, "../", "article", ld)}
</head>
<body data-page="lesson" data-prefix="../" data-lang="en">
  <a class="skip-link" href="#app">Skip to main content</a>
  <div class="mast-top" id="mastTop"></div>
  <header class="topbar" id="topbar"></header>
  <main id="app">
    <noscript>
      <article class="lesson-shell">
        <div class="lesson-kicker">Module ${esc(L.num)} · ${esc(L.period.en)}</div>
        <h1 class="lesson-title">${esc(L.title.en)}</h1>
        <p class="lesson-sub">${esc(L.subtitle.en)}</p>
        <p><strong>Big Question:</strong> ${esc(L.bigQuestion.en)}</p>
        ${fallbackParas}
        <p><a href="../index.html">Back to Free Bengal Chronicle</a></p>
      </article>
    </noscript>
  </main>
  <footer class="site-foot" id="siteFoot"></footer>
  <div class="modal-bg" id="onboardModal" hidden></div>

  <script>window.INITIAL_LESSON = ${JSON.stringify(L.slug)};</script>
  <script src="../data/site.js"></script>
  <script src="../data/lessons.js"></script>
  <script src="../data/encyclopedia.js"></script>
  <script src="../assets/encyclopedia-ui.js"></script>
  <script src="../assets/app.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, filename), html, "utf8");
  console.log(`Built lessons/${filename}`);
}

// Custom GitHub Pages 404.html (uses absolute site paths via base href or safe root links)
const html404 = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Page Not Found · Free Bengal Chronicle</title>
  <link rel="stylesheet" href="./assets/styles.css" />
</head>
<body data-theme="light">
  <main class="wrap" style="max-width:680px;padding:72px 24px;text-align:center;">
    <span class="sec-kicker">404 · ARCHIVE INDEX</span>
    <h1 style="font-size:clamp(30px,5vw,46px);margin:8px 0 12px;">Page not found in the Chronicle</h1>
    <p style="color:var(--ink-2);font-size:16px;margin-bottom:28px;">This link may have moved or been renamed. Explore the live bilingual curriculum, primary sources, atlas, or master timeline below.</p>
    <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
      <a class="btn btn-primary" href="./index.html">Home (01–09)</a>
      <a class="btn btn-ghost" href="./sources.html">Primary Sources</a>
      <a class="btn btn-ghost" href="./timeline.html">Timeline</a>
      <a class="btn btn-ghost" href="./atlas.html">Atlas Slider</a>
      <a class="btn btn-ghost" href="./glossary.html">Glossary (50)</a>
    </div>
  </main>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, "404.html"), html404, "utf8");
console.log("Built 404.html");

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), xml, "utf8");
console.log(`Built sitemap.xml (${sitemapUrls.length} URLs)`);
