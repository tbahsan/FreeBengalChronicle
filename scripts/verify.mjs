#!/usr/bin/env node
/* ============================================================
   Free Bengal Chronicle, Automated Integrity Verifier (CI Gate)
   Checks: JS syntax, EN/BN completeness, 9/9 EN & BN mode scaling,
   local HTML links, literal HTML doc-tag safety, sitemap count.
   Usage: node scripts/verify.mjs
   ============================================================ */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
let failures = 0;
const fail = (msg) => { console.error("✗", msg); failures++; };
const ok = (msg) => console.log("✓", msg);

// 1. JS syntax check
const jsFiles = [
  "data/site.js", "data/lessons.js", "data/archive.js", "data/encyclopedia.js",
  "assets/encyclopedia-ui.js", "assets/inquiries-ui.js", "assets/app.js", "data/inquiries.js", "data/inquiries-en.js", "sw.js"
];
for (const fp of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", path.join(ROOT, fp)]);
  } catch (e) {
    fail(`Syntax error in ${fp}`);
  }
}
ok(`Syntax OK on all ${jsFiles.length} JS files`);

// 2. Zero literal HTML doc/script/style tags inside inline-embeddable JS
const BAD_TAGS = ["<!doctype", "<html", "</html>", "<head>", "</head>", "<body", "</body>", "<script", "</script", "<style>", "</style>", "<title>", "</title>"];
for (const fp of jsFiles.filter((f) => f !== "sw.js")) {
  const low = fs.readFileSync(path.join(ROOT, fp), "utf8").toLowerCase();
  for (const b of BAD_TAGS) {
    if (low.includes(b)) fail(`Forbidden literal ${b} in ${fp}`);
  }
}
ok("Arena viewer safety check passed (0 literal doc tags in JS)");

// 3. Lessons 9/9 EN & BN strict mode-scaling monotonicity + local plates
const lCtx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data/lessons.js"), "utf8"), lCtx);
const LESSONS = lCtx.window.LESSONS || [];
const wc = (arr) => (arr || []).join(" ").trim().split(/\s+/).filter(Boolean).length;
if (LESSONS.length !== 9) fail(`Expected 9 lessons, found ${LESSONS.length}`);
for (const m of LESSONS) {
  const ec = wc(m.narrative.curious.en), ed = wc(m.narrative.deepdive.en), es = wc(m.narrative.scholarly.en);
  const bc = wc(m.narrative.curious.bn), bd = wc(m.narrative.deepdive.bn), bs = wc(m.narrative.scholarly.bn);
  if (!(ec < ed && ed < es)) fail(`Lesson ${m.num} EN non-monotonic: ${ec}/${ed}/${es}`);
  if (!(bc < bd && bd < bs)) fail(`Lesson ${m.num} BN non-monotonic: ${bc}/${bd}/${bs}`);
  if (!m.lastVerified) fail(`Lesson ${m.num} missing lastVerified`);
  if (!m.changelog?.length) fail(`Lesson ${m.num} missing changelog`);
  const mapFile = path.join(ROOT, m.mapPlate.src.replace(/^\.\//, ""));
  if (!fs.existsSync(mapFile)) fail(`Lesson ${m.num} missing mapPlate ${m.mapPlate.src}`);
}
ok("All 9 modules pass EN & BN strict monotonicity, plates, verified dates & changelogs");

// 4. Encyclopedia EN/BN completeness
const eCtx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data/encyclopedia.js"), "utf8"), eCtx);
const E = eCtx.window.ENCYCLOPEDIA || {};
function chkBi(obj, loc) {
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    if ("en" in obj && "bn" in obj) {
      if (!obj.en || (Array.isArray(obj.en) && !obj.en.length)) fail(`Empty EN at ${loc}`);
      if (!obj.bn || (Array.isArray(obj.bn) && !obj.bn.length)) fail(`Empty BN at ${loc}`);
      return;
    }
    for (const [k, v] of Object.entries(obj)) chkBi(v, `${loc}.${k}`);
  } else if (Array.isArray(obj)) obj.forEach((v, i) => chkBi(v, `${loc}[${i}]`));
}
chkBi(E, "ENCYCLOPEDIA");
const iCtx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data/inquiries.js"), "utf8"), iCtx);
const IQ = iCtx.window.INQUIRIES_DB || {};
if ((IQ.items || []).length < 258) fail(`Expected >=258 inquiries, got ${(IQ.items||[]).length}`);
for (const sc of IQ.scans || []) {
  if (!fs.existsSync(path.join(ROOT, sc.file))) fail(`Missing archival scan: ${sc.file}`);
}
ok(`Inquiries Bank OK (${IQ.items?.length} inquiries, ${IQ.keyTables?.length} tables, ${IQ.scans?.length} scans)`);
ok(`Encyclopedia OK (${E.primarySources?.length} sources, ${E.themes?.length} themes, ${E.glossary?.length} terms, ${E.people?.length} people, ${E.timeline?.length} timeline events)`);

// 5. Local link check across all generated HTML pages
const htmlFiles = [
  ...fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")),
  ...fs.readdirSync(path.join(ROOT, "lessons")).filter((f) => f.endsWith(".html")).map((f) => `lessons/${f}`)
];
let linkCount = 0;
for (const rel of htmlFiles) {
  const full = path.join(ROOT, rel);
  const base = path.dirname(full);
  const txt = fs.readFileSync(full, "utf8");
  for (const m of txt.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
    const u = m[1];
    if (/^(https?:|data:|mailto:)/.test(u)) continue;
    linkCount++;
    const resolved = path.resolve(base, u);
    if (!fs.existsSync(resolved)) fail(`Broken local ref in ${rel}: ${u}`);
  }
}
ok(`Checked ${linkCount} local refs across ${htmlFiles.length} HTML files`);

// 6. Sitemap & meta files
const sm = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const smCount = (sm.match(/<loc>/g) || []).length;
if (smCount < 20) fail(`Expected >=20 URLs in sitemap.xml, got ${smCount}`);
for (const req of [".nojekyll", "manifest.webmanifest", "sw.js", "robots.txt", "CITATION.cff", "404.html", "LICENSE-CODE", "LICENSE-CONTENT", "assets/favicon.svg", "assets/readme-banner.svg"]) {
  if (!fs.existsSync(path.join(ROOT, req))) fail(`Missing required file: ${req}`);
}
ok(`Sitemap (${smCount} URLs) & all repo metadata/PWA/branding assets present`);

// 7. Zero em-dash (\u2014) policy across all text assets (including .github/*.yml)
const textExts = new Set([".html", ".js", ".mjs", ".css", ".svg", ".md", ".yml", ".yaml", ".cff", ".xml", ".json", ".webmanifest", ".txt"]);
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (textExts.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}
let emTotal = 0;
for (const f of walk(ROOT)) {
  const txt = fs.readFileSync(f, "utf8");
  const hits = (txt.match(/\u2014/g) || []).length;
  if (hits > 0) {
    fail(`Found ${hits} em-dash(es) in ${path.relative(ROOT, f)}`);
    emTotal += hits;
  }
}
if (emTotal === 0) ok("Zero em-dash (U+2014) policy passed across entire repository");

if (failures > 0) {
  console.error(`\nVerification FAILED (${failures} issue${failures === 1 ? "" : "s"})`);
  process.exit(1);
}
console.log("\nALL VERIFICATION CHECKS PASSED (0 failures)!");
