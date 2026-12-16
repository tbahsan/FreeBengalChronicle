# Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত

An open-access, bilingual (**English + বাংলা**), multi-perspective history **teaching platform & interactive encyclopedia** on Bengal and Bangladesh — designed for curious readers, students, educators, and researchers, and built to run free and offline-ready on **GitHub Pages**.

> *"Winners write chronicles. Evidence teaches history."*  
> *"বিজয়ীরা ইতিহাস লেখে। প্রমাণ ইতিহাস শেখায়।"*

---

## Core Platform Features (v2.0)

- **3 Selectable Reading Modes (9/9 EN & BN Strictly Scaled):**
  1. **Curious Reader** (`সহজ পাঠ`) — clear, story-first narrative, daily life & myth-checks.
  2. **Narrative + Deep Dive** (`মূল গল্প + গভীর পাঠ`) — deeper context with expandable evidence & debate panels.
  3. **University Historiography** (`বিশ্ববিদ্যালয় ইতিহাসতত্ত্ব`) — competing scholarly schools, source criticism, sampling limits, and primary citations.
- **Bilingual Throughout:** Full **English & বাংলা** toggle across UI, roadmap, all 9 lessons, 13 primary sources, 5 thematic deep dives, 24 biographies, 50 glossary terms, 38 timeline milestones, and quizzes.
- **Research Transparency Tools:**
  - Exportable **APA 7 / Chicago / BibTeX** citations on every lesson (`❝ Cite`), plus GitHub's native `CITATION.cff`.
  - **`Verified` dates** (Module `09`: `2026-12-15`, Modules `01–08`: `2026-12-01`) and collapsible **`What changed / disputed numbers`** changelogs.
  - Inline clickable glossary tooltips (`.g-term` → popover), reading progress bar, Jump-to-Section TOC, text-size toggle (`A− / A / A+`), zoomable map/SVG lightbox (`75%–350%`), and keyboard shortcuts (`Ctrl+K` or `/` search · `?` shortcuts · `Esc` close).
- **Offline-First PWA & SEO:** Installable via `manifest.webmanifest` + `sw.js`, custom `404.html`, `robots.txt`, OpenGraph/Twitter meta tags, JSON-LD `LearningResource` / `Course` schema, and `sitemap.xml` (`19` URLs).

---

## Live Pages & Interactive Modules

| Page / Route | Contents |
|---|---|
| `index.html` (`#/`) | Broadsheet Bento landing page, 8-era Timeline Ribbon, 7-item Encyclopedia Hub, 9-module grid, 16 `#voices` cards |
| `lessons/01–09*.html` | 9 complete bilingual 3-mode modules (`50,000 BP – 2026 CE`) |
| `sources.html` (`#/sources`) | **Primary Source Reading Room** — 13 excerpts side-by-side with *"What was wrong / left out"* |
| `timeline.html` (`#/timeline`) | **Cross-Era Master Timeline** — 38 filterable milestones (`Politics`, `Economy`, `Culture`, `Rivers`, `Women & Margins`) |
| `themes.html` (`#/themes`) | **5 Under-Covered Deep Dives** — Women, Indigenous/Dalit, West Bengal & diaspora comparison table, Script/Craft/Architecture, River shifts & climate |
| `atlas.html` (`#/atlas`) | **Interactive Historical Atlas Slider** — split-curtain & opacity-blend comparison (`1550 Barros → 1776 Rennell → 1905 → 1947 → 1971 Sectors SVG → Modern Satellite`) |
| `people.html` (`#/people`) | **Key Biographical Profiles** — 24 standalone cards with contested-legacy notes |
| `glossary.html` (`#/glossary`) | **Expanded Glossary** — 50 searchable bilingual terms auto-linked inside lesson prose |
| `reference.html` | **Companion Research Library** — `239` curated resources (`149` free), `15` archival map plates, `67` Muslim historians/philosophers/Sufis, DNA & economic tables |
| `syllabus.html` (`#/syllabus`) | **Custom Printable PDF Syllabus & Teacher's Guide Builder** |
| `progress.html` (`#/progress`) | **Browser Study Desk & JSON Backup** (`fbc_state_v2`, auto-migrating `bhl_state_v1`) |
| `404.html` | Custom GitHub Pages fallback index |

---

## Complete 9-Module Curriculum (`01–09` Live)

1. **01 — Deep Time, Delta Rivers & Bengali DNA** (`50,000 BP – 400 BCE`)
2. **02 — Wari-Bateshwar, Gangaridai & Ancient Empires** (`400 BCE – 1204 CE`)
3. **03 — Sultanate, Sufis & Mughal Wealth — Was Bengal the Richest?** (`1204 – 1757 CE`)
4. **04 — Plassey, Diwani, Permanent Settlement & Early Revolts** (`1757 – 1857 CE`)
5. **05 — Bengal Renaissance, 1905 Partition & 1943 Famine** (`1857 – 1947 CE`)
6. **06 — Partition, 1952 Language Movement & 'Two Economies'** (`1947 – 1970 CE`)
7. **07 — The Liberation War: Frontlines, Diplomacy & Memories** (`1971 CE`)
8. **08 — Rebuilding Bangladesh: Famine, Democracy, RMG & CHT** (`1972 – 2023 CE`)
9. **09 — July 2024, Reform Debates & LDC Deferral to 2029** (`2024 – 2026 CE`)

---

## Build, Verify & Publish to GitHub Pages

Repository: **`https://github.com/tbahsan/FreeBengalChronicle`**  
Live URL: **`https://tbahsan.github.io/FreeBengalChronicle/`**

```bash
# Build all standalone pages, JSON-LD, 404.html, and sitemap.xml (Node 18+)
node scripts/build.mjs

# Run automated CI integrity gate (syntax, EN/BN scaling, local links, safety, PWA files)
node scripts/verify.mjs

# Preview locally
python3 -m http.server 8080
```

GitHub Actions (`.github/workflows/pages.yml`) automatically runs **both `scripts/build.mjs` and `scripts/verify.mjs`** on every push to `main` before deploying to GitHub Pages.

## Key Data Files

- `data/site.js` — Bilingual UI strings, 3-mode definitions, 16 homepage `#voices` cards, legacy 8-term syllabus glossary
- `data/lessons.js` — All 9 bilingual 3-mode lessons, `shortTitle`, `lastVerified`, `changelog`, debates, quizzes, readings
- `data/encyclopedia.js` — `13` primary sources, `5` thematic companions, `50` glossary terms, `24` biographies, `38` timeline milestones
- `data/archive.js` — Companion `239`-entry bibliography (`149` free), `15` archival map records, `67`-entry scholarly directory
- `assets/encyclopedia-ui.js` — Search (`Ctrl+K`/`/`), glossary tooltips, citation modal, reading bar, font-size toggle, lightbox, shortcuts (`?`), SW registration, and all 6 encyclopedia views (`sources`, `themes`, `atlas`, `people`, `glossary`, `timeline`)

## Licensing

- **Code (`assets/`, `scripts/`, `sw.js`, HTML templates):** **MIT License** (`LICENSE-CODE`)
- **Original lesson text, encyclopedia prose & SVG plates (`plate-07`, `plate-08`, `plate-09`):** **CC BY-SA 4.0** (`LICENSE-CONTENT`)
- **Historical raster map plates (`maps/*.jpg`):** Individual attributions documented in [`IMAGE_CREDITS.md`](./IMAGE_CREDITS.md).

## Credits & AI Disclosure

- **Concept, Direction & Maintenance:** [Tasneem Bin Ahsan (তাছনীম বিন আহসান)](https://github.com/tbahsan)
- **AI Disclosure:** Built with AI assistance for drafting, bilingual formatting, verification tooling, and code, under human direction and review. Please cross-check key claims against primary sources and report any error via GitHub Issues.

Related open-source projects: [TariqhNama](https://github.com/tbahsan/TariqhNama) · [AkhirahArchive](https://github.com/tbahsan/AkhirahArchive)
