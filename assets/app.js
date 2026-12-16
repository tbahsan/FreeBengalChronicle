/* ============================================================
   Free Bengal Chronicle / মুক্ত বাংলার ইতিবৃত্ত
   Interactive Bilingual 3-Mode Learning Engine (MIT License)
   - Routes: #/, #roadmap, #voices, #glossary, #/lesson/<slug>,
             #/syllabus, #/progress
   - Also supports data-page="lesson|reference|syllabus|progress"
   - Persistent browser save (fbc_state_v2, auto-migrates bhl_state_v1)
     with portable JSON Export / Import & Custom Printable PDF Syllabus
   ============================================================ */

(function () {
  "use strict";

  const STORE_KEY = "fbc_state_v2";
  const LEGACY_STORE_KEY = "bhl_state_v1";
  const BACKUP_SCHEMA = "free-bengal-chronicle-backup";
  const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
  const GITHUB_REPO_URL = "https://github.com/tbahsan/FreeBengalChronicle";
  const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues/new/choose`;
  const GITHUB_DOCS_BASE = `${GITHUB_REPO_URL}/blob/main`;
  const HOME_ANCHORS = ["roadmap", "plannedModules", "voices", "glossary"];
  const REF_TABS = ["library", "maps", "voices", "dna"];
  const VALID_MODES = ["curious", "deepdive", "scholarly"];
  const VALID_LANGS = ["en", "bn"];

  let currentView = ""; // "home" | "lesson:<slug>" | "reference" | "syllabus" | "progress"
  let activeLessonSlug = null;
  let mobileMenuOpen = false;
  let pendingResume = null; // { slug, scrollPct }
  let pendingImport = null; // sanitized backup awaiting merge/replace
  let importError = "";
  let clearConfirm = false;
  let scrollSaveTimer = null;
  let sylRenderTimer = null;
  let sylMobileTab = "settings"; // "settings" | "preview"
  let sylMoreOpen = false;
  let toastTimer = null;

  function defaultSyllabusPreset() {
    const slugs = typeof LESSONS !== "undefined" ? LESSONS.map((l) => l.slug) : [];
    return {
      title: "",
      institution: "",
      instructor: "",
      term: "",
      lang: "match", // "match" | "en" | "bn" | "both"
      mode: "deepdive",
      audience: "general", // "general" | "school" | "university"
      pacing: "9w", // "self" | "4w" | "9w" | "14w"
      template: "broadsheet", // "broadsheet" | "academic" | "worksheet"
      welcome: "",
      selected: slugs.slice(),
      customNotes: {},
      include: {
        cover: true,
        facts: true,
        prose: true,
        daily: false,
        voice: true,
        conflicts: true,
        teacherGuide: true,
        quiz: true,
        answerKey: true,
        readings: true,
        glossary: true,
        myNotes: false,
      },
    };
  }

  function defaultState() {
    return {
      schema: BACKUP_SCHEMA,
      version: 2,
      updatedAt: null,
      lang: "en",
      mode: "deepdive",
      theme: "light",
      voiceTheme: "all",
      onboarded: false,
      completed: [],
      bookmarks: [],
      quizAnswers: {},
      progress: {},
      lastRead: null,
      notes: {},
      syllabusPreset: defaultSyllabusPreset(),
    };
  }

  function allowedSlugsSet() {
    return new Set(typeof LESSONS !== "undefined" && Array.isArray(LESSONS) ? LESSONS.map((l) => l.slug) : []);
  }

  function clampPct(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  function sanitizeSyllabus(raw) {
    const def = defaultSyllabusPreset();
    if (!raw || typeof raw !== "object") return def;
    const allowed = allowedSlugsSet();
    const out = Object.assign({}, def, {
      title: String(raw.title || "").slice(0, 140),
      institution: String(raw.institution || "").slice(0, 140),
      instructor: String(raw.instructor || "").slice(0, 120),
      term: String(raw.term || "").slice(0, 80),
      lang: ["match", "en", "bn", "both"].includes(raw.lang) ? raw.lang : "match",
      mode: VALID_MODES.includes(raw.mode) ? raw.mode : "deepdive",
      audience: ["general", "school", "university"].includes(raw.audience) ? raw.audience : "general",
      pacing: ["self", "4w", "9w", "14w"].includes(raw.pacing) ? raw.pacing : "9w",
      template: ["broadsheet", "academic", "worksheet"].includes(raw.template) ? raw.template : "broadsheet",
      welcome: String(raw.welcome || "").slice(0, 1200),
      selected: Array.isArray(raw.selected)
        ? [...new Set(raw.selected.filter((s) => typeof s === "string" && allowed.has(s)))]
        : def.selected,
      customNotes: {},
      include: Object.assign({}, def.include),
    });
    if (raw.customNotes && typeof raw.customNotes === "object") {
      Object.keys(raw.customNotes).forEach((slug) => {
        if (allowed.has(slug) && typeof raw.customNotes[slug] === "string") {
          out.customNotes[slug] = raw.customNotes[slug].slice(0, 500);
        }
      });
    }
    if (raw.include && typeof raw.include === "object") {
      Object.keys(def.include).forEach((k) => {
        if (typeof raw.include[k] === "boolean") out.include[k] = raw.include[k];
      });
    }
    return out;
  }

  function sanitizeBackup(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Invalid backup format: expected a JSON object.");
    }
    const allowed = allowedSlugsSet();
    const out = defaultState();
    out.updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt.slice(0, 40) : new Date().toISOString();
    if (VALID_LANGS.includes(raw.lang)) out.lang = raw.lang;
    if (VALID_MODES.includes(raw.mode)) out.mode = raw.mode;
    if (raw.theme === "light" || raw.theme === "dark") out.theme = raw.theme;
    if (typeof raw.voiceTheme === "string") out.voiceTheme = raw.voiceTheme.slice(0, 40);
    if (typeof raw.onboarded === "boolean") out.onboarded = raw.onboarded;

    if (Array.isArray(raw.completed)) {
      out.completed = [...new Set(raw.completed.filter((s) => typeof s === "string" && allowed.has(s)))];
    }
    if (Array.isArray(raw.bookmarks)) {
      out.bookmarks = [...new Set(raw.bookmarks.filter((s) => typeof s === "string" && allowed.has(s)))];
    }
    if (raw.quizAnswers && typeof raw.quizAnswers === "object") {
      Object.keys(raw.quizAnswers).forEach((k) => {
        const m = k.match(/^([a-z0-9-]+):(\d+)$/i);
        const val = Number(raw.quizAnswers[k]);
        if (m && allowed.has(m[1]) && Number.isInteger(val) && val >= 0 && val <= 9) {
          out.quizAnswers[k] = val;
        }
      });
    }
    if (raw.progress && typeof raw.progress === "object") {
      Object.keys(raw.progress).forEach((slug) => {
        const entry = raw.progress[slug];
        if (allowed.has(slug) && entry && typeof entry === "object") {
          out.progress[slug] = {
            scrollPct: clampPct(entry.scrollPct),
            visits: Math.max(1, Math.min(9999, Math.round(Number(entry.visits) || 1))),
            lastTs: typeof entry.lastTs === "string" ? entry.lastTs.slice(0, 40) : null,
          };
        }
      });
    }
    if (raw.lastRead && typeof raw.lastRead === "object" && allowed.has(raw.lastRead.slug)) {
      out.lastRead = {
        slug: raw.lastRead.slug,
        mode: VALID_MODES.includes(raw.lastRead.mode) ? raw.lastRead.mode : out.mode,
        scrollPct: clampPct(raw.lastRead.scrollPct),
        ts: typeof raw.lastRead.ts === "string" ? raw.lastRead.ts.slice(0, 40) : null,
      };
    }
    if (raw.notes && typeof raw.notes === "object") {
      Object.keys(raw.notes).forEach((slug) => {
        if (allowed.has(slug) && typeof raw.notes[slug] === "string") {
          const txt = raw.notes[slug].slice(0, 8000);
          if (txt.trim()) out.notes[slug] = txt;
        }
      });
    }
    if (raw.syllabusPreset) {
      out.syllabusPreset = sanitizeSyllabus(raw.syllabusPreset);
    }
    return out;
  }

  function readStore() {
    try {
      const v2 = localStorage.getItem(STORE_KEY);
      if (v2) return sanitizeBackup(JSON.parse(v2));
      const legacy = localStorage.getItem(LEGACY_STORE_KEY);
      if (legacy) return sanitizeBackup(JSON.parse(legacy));
      return defaultState();
    } catch {
      return defaultState();
    }
  }

  const state = readStore();

  function saveStore() {
    state.schema = BACKUP_SCHEMA;
    state.version = 2;
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {}
  }

  const $ = (s) => document.querySelector(s);
  const esc = (str) =>
    String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const t = (obj, forceLang) => {
    if (obj == null) return "";
    if (typeof obj === "string") return obj;
    const lg = forceLang || state.lang;
    return obj[lg] || obj.en || "";
  };

  function showToast(msg) {
    let el = document.getElementById("toastBar");
    if (!el && document.body && typeof document.createElement === "function") {
      el = document.createElement("div");
      el.id = "toastBar";
      el.className = "toast-bar";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      if (document.body.appendChild) document.body.appendChild(el);
    }
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.style.display = "block";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (el) el.style.display = "none";
    }, 2600);
  }

  function lessonQuizStats(L) {
    let answered = 0;
    let correct = 0;
    (L.quiz || []).forEach((q, qi) => {
      const pick = state.quizAnswers[`${L.slug}:${qi}`];
      if (typeof pick === "number") {
        answered += 1;
        if (pick === q.answer) correct += 1;
      }
    });
    return { answered, correct, total: (L.quiz || []).length };
  }

  function totalDeskBadges() {
    const noteCount = Object.keys(state.notes || {}).filter((k) => (state.notes[k] || "").trim()).length;
    return state.completed.length + state.bookmarks.length + noteCount;
  }

  function formatRelDate(iso, bn) {
    if (!iso) return bn ? "সংরক্ষিত নয়" : "Not saved yet";
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(bn ? "bn-BD" : "en-US", { year: "numeric", month: "short", day: "numeric" });
    } catch {
      return iso.slice(0, 10);
    }
  }

  function getArchiveCounts() {
    const hasArchive = typeof RESOURCES !== "undefined" && Array.isArray(RESOURCES);
    const hasMaps = typeof HISTORICAL_MAPS !== "undefined" && Array.isArray(HISTORICAL_MAPS);
    const hasHist =
      typeof MUSLIM_HISTORIANS !== "undefined" &&
      typeof MUSLIM_PHILOSOPHERS !== "undefined" &&
      typeof SUFI_SAINTS !== "undefined";
    return {
      free: hasArchive ? RESOURCES.filter((r) => r.free).length : 149,
      total: hasArchive ? RESOURCES.length : 239,
      maps: hasMaps ? HISTORICAL_MAPS.length : 15,
      voicesDir: hasHist ? MUSLIM_HISTORIANS.length + MUSLIM_PHILOSOPHERS.length + SUFI_SAINTS.length : 67,
    };
  }

  function applyAttrs() {
    document.body.dataset.lang = state.lang;
    document.documentElement.lang = state.lang === "bn" ? "bn" : "en";
    document.documentElement.dataset.theme = state.theme;
  }

  function renderMasthead() {
    const bn = state.lang === "bn";
    const mast = $("#mastTop");
    if (!mast) return;
    mast.innerHTML = `
      <div class="mast-top-in">
        <span class="mast-meta hide-sm">${bn ? "খণ্ড ১ · ৫০,০০০ পূর্বে–২০২৬" : "Vol. I · 50,000 BP–2026"}</span>
        <span class="mast-tagline">${bn ? "সব সময় স্বাধীনভাবে থাকতে ভালোবাসা এক জনপদের ইতিবৃত্ত" : "An independent, evidence-first chronicle of Bengal &amp; Bangladesh"}</span>
        <span class="mast-meta hide-sm">${bn ? "ইংরেজি · বাংলা · উন্মুক্ত লাইসেন্স" : "EN · বাংলা · MIT / CC BY-SA 4.0"}</span>
      </div>`;
  }

  const bnDigits = (v) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
  function getActiveNavKey() {
    const pg = (document.body.dataset.page || "").toLowerCase();
    const h = (location.hash || "").toLowerCase();
    if (pg === "reference") return "reference";
    if (h.startsWith("#/inquiries") || pg === "inquiries") return "inquiries";
    if (h.startsWith("#/sources") || pg === "sources") return "sources";
    if (h.startsWith("#/atlas") || pg === "atlas") return "atlas";
    if (h.startsWith("#/syllabus") || pg === "syllabus") return "syllabus";
    if (h.startsWith("#/progress") || pg === "progress") return "progress";
    if (h.startsWith("#/timeline") || h.startsWith("#/themes") || h.startsWith("#/people") || h.startsWith("#/glossary")) return "";
    if (pg === "home" || pg === "lesson") return "home";
    return "";
  }

  function renderTopbar(prefix) {
    const p = prefix || "./";
    const u = SITE.ui;
    const bn = state.lang === "bn";
    const header = $("#topbar");
    if (!header) return;
    const deskCount = totalDeskBadges();
    const act = getActiveNavKey();
    const aAttr = (k) => (act === k ? ' class="active" aria-current="page"' : "");

    const navHTML = `
      <a href="${p}index.html#/"${aAttr("home")}>${bn ? "অধ্যায়" : esc(t(u.navCurriculum))}</a>
      <a href="${p}index.html#/inquiries"${aAttr("inquiries")}>${bn ? "প্রমাণ কোষ" : "Evidence"}</a>
      <a href="${p}index.html#/sources"${aAttr("sources")}>${bn ? "উৎসকক্ষ" : "Sources"}</a>
      <a href="${p}index.html#/atlas"${aAttr("atlas")}>${bn ? "অ্যাটলাস" : "Atlas"}</a>
      <a href="${p}reference.html"${aAttr("reference")}>${esc(t(u.navLibrary))}</a>
      <a href="${p}index.html#/syllabus"${aAttr("syllabus")}>${bn ? "পাঠ্যক্রম" : "Syllabus"}</a>
      <a href="${p}index.html#/progress"${aAttr("progress")}>${bn ? "ডেস্ক" : "Desk"}${deskCount > 0 ? `<span class="desk-dot" aria-label="${deskCount} saved">${deskCount}</span>` : ""}</a>`;

    const mobileExtra = `
      <div class="mobile-nav-div">${bn ? "আরও অন্বেষণ" : "More Archives"}</div>
      <a href="${p}index.html#/timeline">${bn ? `ইতিহাস কালরেখা (${bnDigits((window.ENCYCLOPEDIA?.timeline||[]).length||52)})` : `Master Timeline (${(window.ENCYCLOPEDIA?.timeline||[]).length||52})`}</a>
      <a href="${p}index.html#/themes">${bn ? "বিশেষ অধ্যায়: নারী, আদিবাসী, পশ্চিমবঙ্গ ও নদী" : "Themes (Women · Indigenous · WB · Rivers)"}</a>
      <a href="${p}index.html#/people">${bn ? `প্রধান ব্যক্তিত্ব (${bnDigits((window.ENCYCLOPEDIA?.people||[]).length||36)})` : `Biographies (${(window.ENCYCLOPEDIA?.people||[]).length||36})`}</a>
      <a href="${p}index.html#/glossary">${bn ? `পরিভাষা (${bnDigits((window.ENCYCLOPEDIA?.glossary||[]).length||64)})` : `Glossary (${(window.ENCYCLOPEDIA?.glossary||[]).length||64})`}</a>
      <a href="${p}index.html#voices">${esc(t(u.navVoices))}</a>
      <a href="${GITHUB_ISSUES_URL}" target="_blank" rel="noopener">${esc(t(u.navContribute))} ↗</a>`;

    header.innerHTML = `
      <div class="mast-nav">
        <div class="nav-left">
          <a class="brand" href="${p}index.html#/">
            <span class="diamond-mark" aria-hidden="true"><i></i></span>
            <span class="brand-name">${bn ? "<em>মুক্ত</em> বাংলার ইতিবৃত্ত" : "<em>Free</em> Bengal Chronicle"}</span>
          </a>
          <nav class="nav-links" aria-label="${bn ? "মূল মেনু" : "Primary navigation"}">
            ${navHTML}
          </nav>
        </div>
        <div class="controls">
          <button type="button" class="menu-btn" id="menuToggleBtn" aria-expanded="${mobileMenuOpen ? "true" : "false"}" aria-controls="mobileNav" aria-label="${bn ? "মেনু খুলুন" : "Toggle navigation menu"}">
            <span aria-hidden="true">${mobileMenuOpen ? "✕" : "☰"}</span>
            <span>${bn ? "মেনু" : "Menu"}</span>
          </button>
          <button type="button" class="icon-btn search-trigger" id="globalSearchBtn" title="${bn ? "অনুসন্ধান (Ctrl+K)" : "Search everything (Ctrl+K)"}" aria-label="${bn ? "অনুসন্ধান" : "Search"}">⌕</button>
          <div class="seg" role="group" aria-label="${bn ? "ভাষা" : "Language"}">
            <button type="button" data-lang="en" class="${state.lang === "en" ? "active" : ""}" aria-pressed="${state.lang === "en"}">EN</button>
            <button type="button" data-lang="bn" class="${state.lang === "bn" ? "active" : ""}" aria-pressed="${state.lang === "bn"}">বাংলা</button>
          </div>
          <div class="seg modes" role="group" aria-label="${bn ? "পড়ার স্তর" : "Reading mode"}">
            ${SITE.modes
              .map(
                (m) =>
                  `<button type="button" data-mode="${m.id}" class="${state.mode === m.id ? "active" : ""}" aria-pressed="${state.mode === m.id}" title="${esc(t(m.label))}">${esc(t(m.short))}</button>`
              )
              .join("")}
          </div>
          <button type="button" class="icon-btn" id="themeBtn" aria-pressed="${state.theme === "dark"}" aria-label="${state.theme === "light" ? (bn ? "গাঢ় সুন্দরবন থিম চালু করুন" : "Switch to Sundarbans dark mode") : (bn ? "হালকা কাগজ থিম চালু করুন" : "Switch to parchment light mode")}" title="${state.theme === "light" ? "Sundarbans dark mode" : "Parchment light mode"}">${state.theme === "light" ? "☾" : "☀"}</button>
        </div>
      </div>
      <nav class="mobile-nav ${mobileMenuOpen ? "open" : ""}" id="mobileNav" aria-label="${bn ? "মোবাইল মেনু" : "Mobile navigation"}">
        ${navHTML}
        ${mobileExtra}
      </nav>`;

    const menuBtn = $("#menuToggleBtn");
    const mobileNav = $("#mobileNav");
    menuBtn.addEventListener("click", () => {
      mobileMenuOpen = !mobileMenuOpen;
      menuBtn.setAttribute("aria-expanded", String(mobileMenuOpen));
      menuBtn.querySelector("span").textContent = mobileMenuOpen ? "✕" : "☰";
      mobileNav.classList.toggle("open", mobileMenuOpen);
    });
    mobileNav.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        mobileMenuOpen = false;
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.querySelector("span").textContent = "☰";
        mobileNav.classList.remove("open");
      })
    );

    header.querySelectorAll("[data-lang]").forEach((b) =>
      b.addEventListener("click", () => {
        state.lang = b.dataset.lang;
        saveStore();
        rerender({ force: true });
      })
    );
    header.querySelectorAll("[data-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        state.mode = b.dataset.mode;
        saveStore();
        rerender({ force: true });
      })
    );
    $("#themeBtn").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveStore();
      applyAttrs();
      renderTopbar(prefix);
    });
  }

  function renderFooter(prefix) {
    const p = prefix || "./";
    const foot = $("#siteFoot");
    if (!foot) return;
    const bn = state.lang === "bn";
    const counts = getArchiveCounts();
    foot.innerHTML = `
      <div class="wrap">
        <div class="foot-grid">
          <div class="foot-col foot-brand-col">
            <a class="foot-brand" href="${p}index.html#/">
              <span class="diamond-mark" aria-hidden="true"><i></i></span>
              <span>${bn ? "<em>মুক্ত</em> বাংলার ইতিবৃত্ত" : "<em>Free</em> Bengal Chronicle"}</span>
            </a>
            <p class="foot-mission">${bn
              ? "নদী, মানুষ আর সময়ের বাঁকে গড়ে ওঠা বাংলা ও বাংলাদেশের প্রাগৈতিহাসিক যুগ থেকে বর্তমান পর্যন্ত একটি উন্মুক্ত, দ্বিভাষিক ইতিহাস সংগ্রহশালা। প্রাচীন শিলালিপি থেকে সাম্প্রতিক দলিল, প্রতিটি উৎসকে এখানে তার সীমাবদ্ধতা ও ভিন্নমতের পাশাপাশি তুলনামূলকভাবে উপস্থাপন করা হয়েছে।"
              : "An open, bilingual history archive of Bengal and Bangladesh from prehistory to the present, shaped by rivers, people, and change. From ancient inscriptions to recent records, every source is presented comparatively alongside its limits and competing perspectives."}</p>
            <div class="foot-meta-note">${bn
              ? "কোড: MIT লাইসেন্স · মূল পাঠ: CC BY-SA 4.0 · গিটহাব পেজেসে প্রকাশিত"
              : "Code: MIT · Original lessons: CC BY-SA 4.0 · Built for GitHub Pages"}</div>
          </div>

          <div class="foot-col foot-col-nav">
            <h4>${bn ? "পাঠ ও প্রমাণ" : "Read & Evidence"}</h4>
            <ul>
              <li><a href="${p}index.html#roadmap">${esc(t(SITE.ui.navCurriculum))}</a></li>
              <li><a href="${p}index.html#/inquiries">${bn ? "প্রমাণ কোষ ও প্রশ্নোত্তর (২৫৮)" : "Evidence Bank (258 Q&A)"}</a></li>
              <li><a href="${p}index.html#/sources">${bn ? `মূল উৎসকক্ষ (${bnDigits((window.ENCYCLOPEDIA?.primarySources||[]).length||21)})` : `Primary Sources (${(window.ENCYCLOPEDIA?.primarySources||[]).length||21})`}</a></li>
              <li><a href="${p}index.html#/timeline">${bn ? `কালরেখা (${bnDigits((window.ENCYCLOPEDIA?.timeline||[]).length||52)})` : `Master Timeline (${(window.ENCYCLOPEDIA?.timeline||[]).length||52})`}</a></li>
              <li><a href="${p}index.html#/themes">${bn ? "বিশেষ অধ্যায় (৫)" : "Deep Themes (5)"}</a></li>
              <li><a href="${p}index.html#/people">${bn ? `প্রধান ব্যক্তিত্ব (${bnDigits((window.ENCYCLOPEDIA?.people||[]).length||36)})` : `Biographies (${(window.ENCYCLOPEDIA?.people||[]).length||36})`}</a></li>
            </ul>
          </div>

          <div class="foot-col foot-col-nav">
            <h4>${bn ? "টুলস ও সংগ্রহ" : "Tools & Archive"}</h4>
            <ul>
              <li><a href="${p}index.html#/atlas">${bn ? "মানচিত্র তুলনা (অ্যাটলাস)" : "Atlas Map Slider"}</a></li>
              <li><a href="${p}index.html#/glossary">${bn ? `পরিভাষা (${bnDigits((window.ENCYCLOPEDIA?.glossary||[]).length||64)})` : `Glossary (${(window.ENCYCLOPEDIA?.glossary||[]).length||64})`}</a></li>
              <li><a href="${p}index.html#/syllabus">${bn ? "প্রিন্টযোগ্য PDF পাঠ্যক্রম ও গাইড" : "PDF Syllabus Builder"}</a></li>
              <li><a href="${p}index.html#/progress">${bn ? "পড়ার ডেস্ক ও JSON ব্যাকআপ" : "Study Desk & Backup"}</a></li>
              <li><a href="${p}reference.html">${bn ? `গ্রন্থাগার ও ${bnDigits(counts.maps)} মানচিত্র` : `Library & ${counts.maps} Maps`}</a></li>
            </ul>
          </div>

          <div class="foot-col foot-col-open">
            <h4>${bn ? "উন্মুক্ত প্রকল্প" : "Open Project"}</h4>
            <ul>
              <li><a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener">${bn ? "গিটহাব রিপোজিটরি ↗" : "GitHub Repository ↗"}</a></li>
              <li><a href="${GITHUB_ISSUES_URL}" target="_blank" rel="noopener">${bn ? "ত্রুটি বা ভিন্নমত জানান ↗" : "Report Dispute / Edit ↗"}</a></li>
              <li><a href="${GITHUB_DOCS_BASE}/CONTRIBUTING.md" target="_blank" rel="noopener">${esc(t(SITE.ui.navContribute))} ↗</a></li>
              <li><a href="${GITHUB_DOCS_BASE}/IMAGE_CREDITS.md" target="_blank" rel="noopener">${bn ? "ছবি ও মানচিত্রের সূত্র ↗" : "Image & Map Credits ↗"}</a></li>
              <li><a href="${GITHUB_DOCS_BASE}/SOURCES.md" target="_blank" rel="noopener">${bn ? "সূত্রপঞ্জি ও যাচাই ↗" : "Sources & Caveats ↗"}</a></li>
            </ul>
          </div>

          <div class="foot-col foot-col-colophon">
            <h4>${bn ? "পরিচিতি ও ঘোষণা" : "Colophon & Disclosure"}</h4>
            <p class="foot-credit">${bn
              ? `ধারণা, নির্দেশনা ও রক্ষণাবেক্ষণে: <a href="https://github.com/tbahsan" target="_blank" rel="noopener">তাছনীম বিন আহসান</a> <span class="foot-en">(Tasneem Bin Ahsan)</span>`
              : `Concept, Direction &amp; Maintenance: <a href="https://github.com/tbahsan" target="_blank" rel="noopener">Tasneem Bin Ahsan</a>`}</p>
            <p class="foot-ai">${bn
              ? "কৃত্রিম বুদ্ধিমত্তা (AI) ঘোষণা: এই প্রকল্পের খসড়া, দ্বিভাষিক বিন্যাস ও কোড তৈরিতে কৃত্রিম বুদ্ধিমত্তার সহায়তা নেওয়া হয়েছে; চূড়ান্ত নির্দেশনা, বাছাই ও রক্ষণাবেক্ষণ মানুষের দ্বারা পরিচালিত। গুরুত্বপূর্ণ তথ্য মূল উৎসের সাথে যাচাই করার অনুরোধ রইল।"
              : "AI disclosure: This project was created with the help of artificial intelligence for drafting, bilingual formatting, and code, under human direction and review. Please cross-check key claims against primary sources and report any error via GitHub Issues."}</p>
          </div>
        </div>

        <div class="foot-bottom">
          <div>${bn
            ? "© ২০২৬ মুক্ত বাংলার ইতিবৃত্ত · সর্বশেষ হালনাগাদ ডিসেম্বর ২০২৬"
            : "© 2026 Free Bengal Chronicle · Updated December 2026"}</div>
          <div class="foot-sister">
            <span>${bn ? "তাছনীম বিন আহসানের অন্যান্য উন্মুক্ত কাজ:" : "Also by Tasneem Bin Ahsan:"}</span>
            <a href="https://github.com/tbahsan/TariqhNama" target="_blank" rel="noopener" title="Living Geohistorical Manuscript & Interactive Atlas of Islamic and Bengali Civilizations (560–1924 CE)">TariqhNama</a>
            <span aria-hidden="true">·</span>
            <a href="https://github.com/tbahsan/AkhirahArchive" target="_blank" rel="noopener" title="Open-source multilingual digital library & timeline (offline-first, Bengali/Persian/31 languages)">AkhirahArchive</a>
            <span aria-hidden="true">·</span>
            <a href="https://github.com/tbahsan?tab=repositories" target="_blank" rel="noopener">${bn ? "সব প্রকল্প ↗" : "More on GitHub ↗"}</a>
          </div>
        </div>
      </div>`;
  }

  function closeOnboarding() {
    const el = $("#onboardModal");
    state.onboarded = true;
    saveStore();
    if (el) el.hidden = true;
  }

  function renderOnboarding(restoreFocusSelector) {
    const el = $("#onboardModal");
    if (state.onboarded || !el) {
      if (el) el.hidden = true;
      return;
    }
    const u = SITE.ui;
    const bn = state.lang === "bn";
    el.hidden = false;
    el.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="obTitle">
        <button type="button" class="modal-close" id="obCloseBtn" aria-label="${bn ? "বন্ধ করুন" : "Close chooser"}">×</button>
        <div class="tile-eyebrow" style="margin-bottom:12px;">${esc(t(SITE.brand))}</div>
        <h2 id="obTitle">${esc(t(u.chooseExperience))}</h2>
        <p>${esc(t(u.onboardSub))}</p>
        <div class="pick-row" role="group" aria-label="${bn ? "ভাষা নির্বাচন" : "Select language"}">
          <button type="button" class="btn btn-sm ${state.lang === "en" ? "btn-primary" : "btn-ghost"}" data-ob-lang="en" aria-pressed="${state.lang === "en"}">English</button>
          <button type="button" class="btn btn-sm ${state.lang === "bn" ? "btn-primary" : "btn-ghost"}" data-ob-lang="bn" aria-pressed="${state.lang === "bn"}">বাংলা (Bangla)</button>
        </div>
        <div class="mode-picks" role="group" aria-label="${bn ? "পড়ার স্তর নির্বাচন" : "Select reading level"}">
          ${SITE.modes
            .map(
              (m) => `
            <button type="button" class="mode-pick ${state.mode === m.id ? "selected" : ""}" data-ob-mode="${m.id}" aria-pressed="${state.mode === m.id}">
              <strong>${esc(t(m.label))}</strong>
              <span>${esc(t(m.desc))}</span>
            </button>`
            )
            .join("")}
        </div>
        <button type="button" class="btn btn-primary" id="obStartBtn">${esc(t(u.begin))} →</button>
      </div>`;

    el.querySelectorAll("[data-ob-lang]").forEach((b) =>
      b.addEventListener("click", () => {
        const lang = b.dataset.obLang;
        state.lang = lang;
        applyAttrs();
        renderOnboarding(`[data-ob-lang="${lang}"]`);
      })
    );
    el.querySelectorAll("[data-ob-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        const mode = b.dataset.obMode;
        state.mode = mode;
        renderOnboarding(`[data-ob-mode="${mode}"]`);
      })
    );
    $("#obCloseBtn").addEventListener("click", () => {
      closeOnboarding();
      rerender({ force: true });
    });
    $("#obStartBtn").addEventListener("click", () => {
      closeOnboarding();
      rerender({ force: true });
    });
    el.onclick = (e) => {
      if (e.target === el) {
        closeOnboarding();
        rerender({ force: true });
      }
    };
    if (restoreFocusSelector) {
      const target = el.querySelector(restoreFocusSelector);
      if (target) target.focus();
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const el = $("#onboardModal");
      if (el && !el.hidden) {
        closeOnboarding();
        rerender({ force: true });
      } else if (mobileMenuOpen) {
        mobileMenuOpen = false;
        renderTopbar(document.body.dataset.prefix || "./");
      }
    }
  });

  /* ---------- HOME / CURRICULUM ---------- */
  function renderHome() {
    currentView = "home";
    activeLessonSlug = null;
    const app = $("#app");
    const u = SITE.ui;
    const bn = state.lang === "bn";
    const counts = getArchiveCounts();
    const modeObj = SITE.modes.find((m) => m.id === state.mode) || SITE.modes[1];
    const totalPilots = LESSONS.length;
    const voiceTotal = (SITE.muslimVoices || []).length;
    const doneCount = LESSONS.filter((l) => state.completed.includes(l.slug)).length;
    const pct = Math.round((doneCount / totalPilots) * 100);
    const lessonBySlug = Object.fromEntries(LESSONS.map((l) => [l.slug, l]));
    const liveMods = SITE.roadmap.filter((m) => m.status === "live");
    const plannedMods = SITE.roadmap.filter((m) => m.status !== "live");

    const lastLesson = state.lastRead && lessonBySlug[state.lastRead.slug] ? lessonBySlug[state.lastRead.slug] : null;
    const resumeStripHTML = lastLesson
      ? `
      <div class="resume-strip">
        <div class="resume-info">
          <small>${bn ? "যেখান থেকে থেমেছিলেন সেখান থেকে পড়ুন" : "Continue Where You Left Off"}</small>
          <strong>${bn ? "অধ্যায়" : "Module"} ${lastLesson.num}: ${esc(t(lastLesson.title))}</strong>
          <span>${clampPct(state.lastRead.scrollPct)}% ${bn ? "পড়া হয়েছে" : "read"} · ${formatRelDate(state.lastRead.ts, bn)}</span>
        </div>
        <div class="resume-actions">
          <button type="button" class="btn btn-sm btn-primary" id="resumeLastBtn">${bn ? "পড়া চালিয়ে যান →" : "Resume Reading →"}</button>
          <a class="btn btn-sm btn-ghost" href="#/syllabus">${bn ? "PDF পাঠ্যক্রম তৈরি করুন" : "Syllabus PDF Builder"}</a>
          <a class="btn btn-sm btn-ghost" href="#/progress">${bn ? "ডেস্ক ও JSON ব্যাকআপ" : "Study Desk & Backup"}</a>
        </div>
      </div>`
      : `
      <div class="resume-strip">
        <div class="resume-info">
          <small>${bn ? "ব্যক্তিগত পড়া ও শিক্ষক সহায়িকা" : "Study Desk & Teacher Tools"}</small>
          <strong>${bn ? "নিজের PDF পাঠ্যক্রম বানান, অথবা ব্রাউজারে পড়া ও নোট সংরক্ষণ করুন" : "Build a Custom Printable PDF Syllabus, or Auto-Save Progress & Notes"}</strong>
          <span>${bn ? "কোনো অ্যাকাউন্ট লাগে না · JSON ফাইলে ব্যাকআপ ও ইমপোর্ট করা যাবে" : "100% browser-saved · no account required · portable JSON export & import"}</span>
        </div>
        <div class="resume-actions">
          <a class="btn btn-sm btn-primary" href="#/syllabus">${bn ? "PDF পাঠ্যক্রম ও গাইড" : "Syllabus & Teacher Guide"}</a>
          <a class="btn btn-sm btn-ghost" href="#/progress">${bn ? "পড়ার ডেস্ক ও ব্যাকআপ" : "Study Desk & JSON Backup"}</a>
        </div>
      </div>`;

    const tlLinks = [
      { period: "50,000 BP", label: bn ? "বদ্বীপ ও ডিএনএ" : "Delta & DNA", href: `#/lesson/${LESSONS[0].slug}` },
      { period: "400 BCE", label: bn ? "ওয়ারী-বটেশ্বর ও পাল" : "Ports & Palas", href: `#/lesson/${LESSONS[1].slug}` },
      { period: "1204–1757", label: bn ? "সুলতানি ও মুঘল" : "Sufis & Mughals", href: `#/lesson/${LESSONS[2].slug}` },
      { period: "1757–1947", label: bn ? "পলাশী, ১৯০৫ ও ১৯৪৩" : "Colonial & Famines", href: `#/lesson/${LESSONS[3].slug}` },
      { period: "1947–1970", label: bn ? "দেশভাগ ও ১৯৫২" : "Partition & 1952", href: `#/lesson/${LESSONS[5] ? LESSONS[5].slug : LESSONS[4].slug}` },
      { period: "1971", label: bn ? "মুক্তিযুদ্ধ" : "Liberation War", href: `#/lesson/${LESSONS[6] ? LESSONS[6].slug : LESSONS[5].slug}` },
      { period: "1972–2023", label: bn ? "পুনর্গঠন ও প্রবৃদ্ধি" : "Rebuilding & RMG", href: `#/lesson/${LESSONS[7] ? LESSONS[7].slug : LESSONS[6].slug}` },
      { period: "2024–2026", label: bn ? "জুলাই ২০২৪ ও ২০২৯" : "July '24 & 2029", href: `#/lesson/${LESSONS[8] ? LESSONS[8].slug : LESSONS[7].slug}` },
    ];

    const plannedSectionHTML =
      plannedMods.length > 0
        ? `
          <div class="road-planned-wrap" id="plannedModules">
            <h3 class="road-planned-title">${bn ? `পরিকল্পিত অধ্যায়সমূহ (${plannedMods.length}), অবদান রাখতে স্বাগতম` : `Planned Chapters (${plannedMods.length}), Open for Community Contributions`}</h3>
            <div class="road-planned-grid">
              ${plannedMods
                .map(
                  (m) => `
                <article class="mod-card planned">
                  <div class="mod-body">
                    <div class="mod-top">
                      <span class="mod-num">${m.num}</span>
                      <span class="badge badge-plan">${esc(t(u.plannedBadge))}</span>
                    </div>
                    <div class="mod-period">${esc(t(m.period))}</div>
                    <h3>${esc(t(m.title))}</h3>
                    <p>${esc(t(m.preview))}</p>
                    <div class="mod-foot">
                      <a href="${GITHUB_ISSUES_URL}" target="_blank" rel="noopener" style="font-size:12px;color:var(--muted);font-weight:600;">${esc(t(u.suggestPerspective))}</a>
                    </div>
                  </div>
                </article>`
                )
                .join("")}
            </div>
          </div>`
        : `
          <div class="all-live-banner" id="plannedModules">
            <span>${bn
              ? "সকল ৯টি অধ্যায়ই (৫০,০০০ পূর্বে–২০২৬) এখন চালু। নতুন সূত্র, বাদ পড়া দৃষ্টিভঙ্গি বা সংশোধনের জন্য গিটহাবে প্রস্তাব পাঠাতে পারেন।"
              : "All 9 core chapters (50,000 BP – 2026 CE) are live. Suggest new primary sources, missing perspectives, or updates anytime via GitHub Issues."}</span>
            <div style="display:flex;gap:8px;flex-wrap:nowrap;">
              <a class="btn btn-sm btn-ghost" href="#/syllabus">${bn ? "PDF পাঠ্যক্রম তৈরি" : "PDF Syllabus"}</a>
              <a class="btn btn-sm btn-ghost" href="${GITHUB_ISSUES_URL}" target="_blank" rel="noopener">${bn ? "অবদান / সংশোধন ↗" : "Contribute ↗"}</a>
            </div>
          </div>`;

    app.innerHTML = `
      <section class="hero-sec">
        <div class="wrap">
          <div class="bento">
            <div class="tile tile-lead">
              <div>
                <span class="tile-eyebrow">${esc(t(u.heroEyebrow))}</span>
                <h1>${t(u.heroTitle)}</h1>
                <p>${esc(t(u.heroLead))}</p>
                <div class="tile-actions">
                  <a class="btn btn-primary" href="#/lesson/${lastLesson ? lastLesson.slug : LESSONS[0].slug}">${lastLesson ? (bn ? "পড়া চালিয়ে যান →" : "Continue Reading →") : `${esc(t(u.startLearning))} →`}</a>
                  <a class="btn btn-outline-light" href="#/syllabus">${bn ? "PDF পাঠ্যক্রম তৈরি করুন" : "Build PDF Syllabus"}</a>
                </div>
              </div>
              <div class="prog-mini">
                <span>${esc(t(modeObj.label))} · <strong>${doneCount}/${totalPilots}</strong></span>
                <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
              </div>
            </div>

            <figure class="tile tile-map" style="margin:0;">
              <div class="tile-map-frame">
                <img src="./maps/08-joao-de-barros-bengal-1550.jpg" alt="João de Barros 1550 map of Bengal" />
              </div>
              <figcaption>
                <span>${bn ? "প্লেট ০৮, জোয়াও ডি ব্যারোস (~১৫৫০)" : "Plate 08, João de Barros (c. 1550)"}</span>
                <a href="./reference.html#maps">${bn ? `${counts.maps} মানচিত্র ↗` : `${counts.maps} Maps ↗`}</a>
              </figcaption>
            </figure>

            <div class="tile tile-stat">
              <div>
                <strong>${counts.free}</strong>
                <div style="margin-top:6px;">
                  <span>${bn ? `যাচাইকৃত মুক্ত উৎস (মোট ${counts.total})` : `Verified open-access sources (of ${counts.total} total)`}</span>
                </div>
              </div>
              <div class="stat-mini">
                <div><b>${counts.maps}</b>${bn ? "মানচিত্র" : "Maps"}</div>
                <div><b>${counts.voicesDir}</b>${bn ? "মনীষী" : "Scholars"}</div>
                <div><b>${totalPilots}</b>${bn ? "অধ্যায়" : "Live"}</div>
              </div>
              <a href="./reference.html">${bn ? "গ্রন্থাগার খুলুন →" : "Open Library →"}</a>
            </div>

            <div class="tile tile-quote">
              <small>${bn ? "প্রাথমিক ভাষ্য · ইবনে বতুতা, ১৩৪৫" : "Primary Voice · Ibn Battuta, 1345"}</small>
              <blockquote>${bn ? "“পৃথিবীর কোথাও আমি বাংলার চেয়ে সস্তা জিনিসপত্র দেখিনি... এটি ধানসমৃদ্ধ এক বিশাল দেশ।”" : "“Nowhere on earth have I seen any land where prices are lower than Bengal's... abounding in rice.”"}</blockquote>
              <a href="#voices">${bn ? `${voiceTotal}টি ভাষ্য ও সতর্কতা পড়ুন →` : `Read ${voiceTotal} voices & caveats →`}</a>
            </div>

            <div class="tile tile-index">
              <h3>${bn ? `${totalPilots}টি চালু অধ্যায়` : `${totalPilots} Live Chapters`}</h3>
              <ul>
                ${LESSONS.map(
                  (l) => `<li><a href="#/lesson/${l.slug}" title="${esc(t(l.title))}"><b>${l.num}</b><span>${state.bookmarks.includes(l.slug) ? "★ " : ""}${esc(t(l.shortTitle || l.title))}</span></a></li>`
                ).join("")}
              </ul>
            </div>
          </div>

          <nav class="tl-ribbon" aria-label="${bn ? "যুগভিত্তিক সময়রেখা" : "Historical eras timeline"}">
            ${tlLinks
              .map(
                (item) => `<a class="tl-item" href="${item.href}"><small>${item.period}</small><strong>${esc(item.label)}</strong></a>`
              )
              .join("")}
          </nav>

          ${resumeStripHTML}

          <section class="explore-band" aria-label="${bn ? "গবেষণা ও রেফারেন্স টুলস" : "Explore and interactive tools"}">
            <div class="explore-band-head">
              <strong>${bn ? "অন্বেষণ ও গবেষণা টুলস (এক ক্লিকে প্রবেশ করুন)" : "Explore & Research Tools (One-Click Access)"}</strong>
              <span>${bn ? "পাঠ্যক্রমের বাইরেও মূল দলিল, মানচিত্র তুলনা, কালরেখা, PDF প্রিন্ট ও ব্যাকআপ ব্যবহার করুন" : "Go beyond the chapters with primary texts, drag-and-zoom map comparison, timelines & 3 PDF print templates"}</span>
            </div>
            <div class="explore-cards">
              <a class="explore-card" href="#/inquiries"><span class="ec-ico" aria-hidden="true">?</span><div><strong>${bn ? "প্রমাণ কোষ ও প্রশ্নোত্তর (২৫৮)" : "Evidence Bank (258 Q&A)"}</strong><small>${bn ? "পক্ষে-বিপক্ষে প্রমাণ ও স্ক্যান" : "Myth-checks, tables & scans"}</small></div></a>
              <a class="explore-card" href="#/sources"><span class="ec-ico" aria-hidden="true">❝</span><div><strong>${bn ? `মূল উৎসকক্ষ (${(window.ENCYCLOPEDIA?.primarySources||[]).length||20})` : `Primary Sources (${(window.ENCYCLOPEDIA?.primarySources||[]).length||20})`}</strong><small>${bn ? "প্রতি পৃষ্ঠায় ৫টি ও সমালোচনা" : "5/page with caveats"}</small></div></a>
              <a class="explore-card" href="#/atlas"><span class="ec-ico" aria-hidden="true">◧</span><div><strong>${bn ? "মানচিত্র তুলনা (অ্যাটলাস)" : "Atlas Map Slider"}</strong><small>${bn ? "ড্র্যাগ, জুম ও প্যান করুন" : "Drag, zoom & pan"}</small></div></a>
              <a class="explore-card" href="#/timeline"><span class="ec-ico" aria-hidden="true">⎯</span><div><strong>${bn ? `কালরেখা (${(window.ENCYCLOPEDIA?.timeline||[]).length||52})` : `Timeline (${(window.ENCYCLOPEDIA?.timeline||[]).length||52})`}</strong><small>${bn ? "৫০,০০০ পূর্বে থেকে ২০২৬" : "50k BP to 2026 CE"}</small></div></a>
              <a class="explore-card" href="#/themes"><span class="ec-ico" aria-hidden="true">◈</span><div><strong>${bn ? "বিশেষ অধ্যায় (৫)" : "Deep Themes (5)"}</strong><small>${bn ? "নারী · আদিবাসী · নদী" : "Women · Indigenous · WB"}</small></div></a>
              <a class="explore-card" href="#/people"><span class="ec-ico" aria-hidden="true">◉</span><div><strong>${bn ? `ব্যক্তিত্ব (${(window.ENCYCLOPEDIA?.people||[]).length||36})` : `Biographies (${(window.ENCYCLOPEDIA?.people||[]).length||36})`}</strong><small>${bn ? "শের শাহ থেকে ২০২৬" : "Sher Shah to 2026"}</small></div></a>
              <a class="explore-card" href="#/glossary"><span class="ec-ico" aria-hidden="true">Aa</span><div><strong>${bn ? `পরিভাষা (${(window.ENCYCLOPEDIA?.glossary||[]).length||64})` : `Glossary (${(window.ENCYCLOPEDIA?.glossary||[]).length||64})`}</strong><small>${bn ? "খুঁজুন ও জানুন" : "Searchable terms"}</small></div></a>
              <a class="explore-card" href="#/syllabus"><span class="ec-ico" aria-hidden="true">⎙</span><div><strong>${bn ? "PDF পাঠ্যক্রম (৩ টেমপ্লেট)" : "PDF Syllabus (3 Templates)"}</strong><small>${bn ? "প্রিন্ট ও HTML প্যাক" : "Print & HTML packet"}</small></div></a>
              <a class="explore-card" href="#/progress"><span class="ec-ico" aria-hidden="true">▦</span><div><strong>${bn ? "পড়ার ডেস্ক ও ব্যাকআপ" : "Study Desk & Backup"}</strong><small>${bn ? "নোট, স্কোর ও JSON" : "Notes & JSON backup"}</small></div></a>
              <a class="explore-card" href="./reference.html"><span class="ec-ico" aria-hidden="true">▤</span><div><strong>${bn ? "গ্রন্থাগার (২৩৯ উৎস)" : "Library (239 Sources)"}</strong><small>${bn ? "বাংলা কার্ড ও পেজিং" : "Paginated & localized"}</small></div></a>
              <button type="button" class="explore-card explore-card-btn" data-open-search="1"><span class="ec-ico" aria-hidden="true">⌕</span><div><strong>${bn ? "সব খুঁজুন" : "Global Search"}</strong><small>${bn ? "Ctrl+K বা / বা ?" : "Ctrl+K · / · ?"}</small></div></button>
            </div>
          </section>
        </div>
      </section>

      <div class="jamdani-band" aria-hidden="true"></div>

      <section class="sec" id="roadmap">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <span class="sec-kicker">${bn ? `পাঠক্রম · ${liveMods.length}টি চালু অধ্যায়` : `Curriculum · ${liveMods.length} Live Chapters`}</span>
              <h2>${esc(t(u.roadmapTitle))}</h2>
              <p class="sec-sub">${esc(t(u.roadmapSub))}</p>
            </div>
          </div>

          <div class="road-live-grid">
            ${liveMods
              .map((m) => {
                const isDone = m.slug && state.completed.includes(m.slug);
                const isBm = m.slug && state.bookmarks.includes(m.slug);
                const liveLesson = m.slug ? lessonBySlug[m.slug] : null;
                const prog = m.slug && state.progress[m.slug] ? clampPct(state.progress[m.slug].scrollPct) : 0;
                const qs = liveLesson ? lessonQuizStats(liveLesson) : { answered: 0, correct: 0, total: 0 };
                const badge = isDone
                  ? `<span class="badge badge-done">✓ ${esc(t(u.completed))}</span>`
                  : `<span class="badge badge-live">${esc(t(u.pilotBadge))}</span>`;
                return `
                <article class="mod-card live">
                  ${liveLesson ? `<div class="mod-thumb-wrap"><img src="${esc(liveLesson.mapPlate.src)}" alt="${esc(t(m.title))}" loading="lazy" /></div>` : ""}
                  <div class="mod-body">
                    <div class="mod-top">
                      <span class="mod-num">${isBm ? `<span class="bm-star" title="Bookmarked">★</span>` : ""}${m.num}</span>
                      ${badge}
                    </div>
                    <div class="mod-period">${esc(t(m.period))}</div>
                    <h3>${esc(t(m.title))}</h3>
                    <p>${esc(t(m.preview))}</p>
                    ${
                      prog > 0 || qs.answered > 0 || isDone
                        ? `<div class="mod-prog-row">
                             <div class="mod-prog-track"><div class="mod-prog-fill" style="width:${isDone ? 100 : prog}%"></div></div>
                             <span>${isDone ? "100%" : `${prog}%`}</span>
                             ${qs.answered > 0 ? `<span class="quiz-pill">${qs.correct}/${qs.total}</span>` : ""}
                           </div>`
                        : ""
                    }
                    <div class="mod-foot">
                      <a class="btn btn-sm btn-primary" href="#/lesson/${m.slug}">${prog > 5 && !isDone ? (bn ? "পড়া চালান →" : "Continue →") : esc(t(u.openLesson))}</a>
                      <a href="./lessons/${m.slug}.html" style="font-size:12px;color:var(--muted);font-weight:700;" title="${esc(t(u.standaloneNote))}">HTML ↗</a>
                    </div>
                  </div>
                </article>`;
              })
              .join("")}
          </div>

          ${plannedSectionHTML}
        </div>
      </section>

      <section class="sec">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <span class="sec-kicker">${bn ? "সম্পাদনা নীতি" : "Editorial Standard"}</span>
              <h2>${esc(t(u.whyTeachTitle))}</h2>
            </div>
          </div>
          <div class="pillars">
            ${u.pillars
              .map(
                (p) => `
              <article class="pillar">
                <h3>${esc(t(p.title))}</h3>
                <p>${esc(t(p.body))}</p>
              </article>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="sec" id="voices">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <span class="sec-kicker">${bn ? "প্রাথমিক সূত্র ও ভাষ্য" : "Primary Sources & Perspectives"}</span>
              <h2>${esc(t(SITE.voicesTitle))}</h2>
              <p class="sec-sub">${esc(t(SITE.voicesSub))}</p>
            </div>
            <a class="btn btn-sm btn-ghost" href="./reference.html#voices">${bn ? `সকল ${counts.voicesDir} জন ইতিহাসবিদ ও সুফি দেখুন →` : `Full ${counts.voicesDir} Historians & Sufis →`}</a>
          </div>
          <div class="theme-tabs" role="tablist" aria-label="${bn ? "বিষয় অনুযায়ী বাছাই" : "Filter voices by theme"}">
            ${SITE.voiceThemes
              .map(
                (vt) =>
                  `<button type="button" role="tab" aria-selected="${state.voiceTheme === vt.id}" class="theme-tab ${state.voiceTheme === vt.id ? "active" : ""}" data-vtheme="${vt.id}">${esc(t(vt.label))}</button>`
              )
              .join("")}
          </div>
          <div class="voice-grid" id="voiceGrid"></div>
        </div>
      </section>

      <div class="jamdani-band" aria-hidden="true"></div>

      <section class="sec" id="glossary">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <span class="sec-kicker">${bn ? "দ্রুত রেফারেন্স" : "Quick Reference"}</span>
              <h2>${esc(t(u.glossaryTitle))}</h2>
            </div>
            <a class="btn btn-sm btn-ghost" href="#/glossary">${bn ? `সব ${(window.ENCYCLOPEDIA?.glossary||[]).length||64}টি পরিভাষা দেখুন →` : `Browse all ${(window.ENCYCLOPEDIA?.glossary||[]).length||64} terms →`}</a>
          </div>
          <div class="gloss-grid">
            ${SITE.glossary
              .map(
                (g) => `
              <article class="gloss-card">
                <strong>${esc(t(g.term))}</strong>
                <p>${esc(t(g.def))}</p>
              </article>`
              )
              .join("")}
          </div>
        </div>
      </section>`;

    const resumeBtn = $("#resumeLastBtn");
    if (resumeBtn && lastLesson) {
      resumeBtn.addEventListener("click", () => {
        pendingResume = { slug: lastLesson.slug, scrollPct: clampPct(state.lastRead.scrollPct) };
        location.hash = `#/lesson/${lastLesson.slug}`;
      });
    }

    const paintVoices = () => {
      const grid = $("#voiceGrid");
      if (!grid) return;
      const items = (SITE.muslimVoices || []).filter(
        (v) => state.voiceTheme === "all" || v.theme === state.voiceTheme
      );
      grid.classList.toggle("cols-3", items.length === 3);
      const labelMap = Object.fromEntries(SITE.voiceThemes.map((x) => [x.id, t(x.label)]));
      grid.innerHTML = items
        .map(
          (v) => `
        <article class="v-card">
          <div class="v-meta">${esc(labelMap[v.theme] || v.theme)}</div>
          <h3>${esc(v.name)}</h3>
          <div class="v-work" title="${esc(v.work)}">${esc(v.work)}</div>
          ${v.quote
            ? `<div class="v-quote">“${esc(t(v.quote))}”</div>`
            : `<div class="v-focus"><strong>${bn ? "গবেষণা ফোকাস:" : "Archival lens:"}</strong> ${esc(t(v.focus || v.themeLabel || (labelMap[v.theme] || v.theme)))}</div>`}
          <p class="v-sum">${esc(t(v.summary))}</p>
          <details class="v-more">
            <summary>${v.caveat ? (bn ? "সতর্কতা ও পূর্ণ নোট" : "Caveat & full note") : (bn ? "পূর্ণ নোট" : "Full note")}</summary>
            <div class="v-more-body">
              <p>${esc(t(v.summary))}</p>
              ${v.caveat ? `<div class="v-caveat"><strong>${bn ? "সতর্কতা / অন্য দিক:" : "Caveat / Other Side:"}</strong> ${esc(t(v.caveat))}</div>` : ""}
            </div>
          </details>
          <div class="v-foot">
            <span class="v-years">${esc(v.years)}</span>
            <a href="${esc(v.url)}" target="_blank" rel="noopener">${bn ? "সূত্র ↗" : "Source ↗"}</a>
          </div>
        </article>`
        )
        .join("");

      grid.querySelectorAll("details.v-more").forEach((d) => {
        d.addEventListener("toggle", () => {
          d.closest(".v-card").classList.toggle("is-open", d.open);
        });
      });
    };

    app.querySelectorAll("[data-vtheme]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.voiceTheme = btn.dataset.vtheme;
        app.querySelectorAll("[data-vtheme]").forEach((x) => {
          const active = x.dataset.vtheme === state.voiceTheme;
          x.classList.toggle("active", active);
          x.setAttribute("aria-selected", String(active));
        });
        paintVoices();
      })
    );
    paintVoices();
  }

  /* ---------- LESSON VIEW ---------- */
  function recordLessonOpen(slug) {
    const prev = state.progress[slug];
    const now = new Date().toISOString();
    state.progress[slug] = {
      scrollPct: prev ? clampPct(prev.scrollPct) : 0,
      visits: prev ? prev.visits + 1 : 1,
      lastTs: now,
    };
    state.lastRead = {
      slug,
      mode: state.mode,
      scrollPct: state.progress[slug].scrollPct,
      ts: now,
    };
    saveStore();
  }

  function renderLesson(slug, prefix) {
    currentView = `lesson:${slug}`;
    const p = prefix || "./";
    const bn = state.lang === "bn";
    const idx = LESSONS.findIndex((l) => l.slug === slug);
    const L = LESSONS[idx >= 0 ? idx : 0];
    const u = SITE.ui;
    const isDone = state.completed.includes(L.slug);
    const isBm = state.bookmarks.includes(L.slug);
    const noteText = state.notes[L.slug] || "";
    const paras = (L.narrative[state.mode] || L.narrative.deepdive)[state.lang] || L.narrative.deepdive.en;
    const prev = idx > 0 ? LESSONS[idx - 1] : null;
    const next = idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;
    const imgSrc = L.mapPlate.src.replace(/^\.\//, p);

    if (activeLessonSlug !== L.slug) {
      activeLessonSlug = L.slug;
      recordLessonOpen(L.slug);
    }

    const conflictsHTML = (L.conflicts || [])
      .map(
        (c) => `
      <div class="conflict-box">
        <h3>⚖ ${esc(t(c.title))}</h3>
        <p class="conflict-intro">${esc(t(u.conflictIntro))}</p>
        <div class="vp-grid">
          ${c.viewpoints
            .map(
              (vp) => `
            <div class="vp-card vp-${vp.tone || "scholar"}">
              <div class="vp-head">
                <strong>${esc(t(vp.label))}</strong>
                <span class="vp-badge">${esc(t(u.evidenceLabel))}: ${esc(t(vp.badge))}</span>
              </div>
              <p>${esc(t(vp.text))}</p>
            </div>`
            )
            .join("")}
        </div>
        ${
          c.scholarlyNote && state.mode !== "curious"
            ? `<div class="scholar-note"><strong>${esc(t(u.scholarlyBoxTitle))}</strong>${esc(t(c.scholarlyNote))}</div>`
            : ""
        }
      </div>`
      )
      .join("");

    const deepDiveHTML =
      state.mode === "deepdive"
        ? `<details class="deep-dive"><summary>${esc(t(u.deepDiveToggle))}</summary><div class="dd-body">${esc(t(L.deepDive))}</div></details>`
        : state.mode === "scholarly"
        ? `<div class="scholar-note" style="margin:22px 0;"><strong>${esc(t(u.scholarlyBoxTitle))}</strong>${esc(t(L.deepDive))}</div>`
        : "";

    const quizHTML = L.quiz
      .map((item, qi) => {
        const key = `${L.slug}:${qi}`;
        const picked = state.quizAnswers[key];
        const answered = typeof picked === "number";
        return `
        <div class="q-item" data-qi="${qi}">
          <p class="q-prompt">${qi + 1}. ${esc(t(item.q))}</p>
          <div class="q-opts">
            ${item.options
              .map((opt, oi) => {
                let cls = "q-opt";
                if (answered) {
                  if (oi === item.answer) cls += " correct";
                  else if (oi === picked) cls += " wrong";
                }
                return `<button type="button" class="${cls}" data-pick="${oi}">${esc(t(opt))}</button>`;
              })
              .join("")}
          </div>
          <div class="q-feedback ${answered ? "show" : ""}">
            <strong>${answered ? (picked === item.answer ? esc(t(u.correct)) : esc(t(u.tryAgain))) : ""}</strong>
            ${esc(t(item.explain))}
          </div>
        </div>`;
      })
      .join("");

    $("#app").innerHTML = `
      <article class="lesson-shell">
        <div class="lesson-nav-top">
          <a class="btn btn-sm btn-ghost" href="${p}index.html#/">${esc(t(u.backHome))}</a>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${isBm ? "btn-primary" : "btn-ghost"}" id="bookmarkBtn" aria-pressed="${isBm}">${isBm ? (bn ? "★ সংরক্ষিত" : "★ Bookmarked") : (bn ? "☆ বুকমার্ক" : "☆ Bookmark")}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="printLessonBtn">${bn ? "প্রিন্ট / PDF" : "Print / PDF"}</button>
            <a class="btn btn-sm btn-ghost" href="${p}index.html#/syllabus">${bn ? "পাঠ্যক্রমে যোগ করুন" : "Syllabus Builder"}</a>
            <button type="button" class="btn btn-sm btn-ghost" id="copyLinkBtn">${esc(t(u.shareLink))}</button>
          </div>
        </div>

        <div class="lesson-kicker">
          ${bn ? "মডিউল" : "Module"} ${L.num} · ${esc(t(L.period))} · ${esc(t(L.readTime))}
        </div>
        <h1 class="lesson-title">${esc(t(L.title))}</h1>
        <p class="lesson-sub">${esc(t(L.subtitle))}</p>

        <div class="big-q">
          <small>${esc(t(u.bigQuestion))}</small>
          <p>${esc(t(L.bigQuestion))}</p>
        </div>

        <div class="facts-grid">
          ${L.quickFacts
            .map((f) => `<div class="fact-box"><small>${esc(t(f.label))}</small><strong>${esc(t(f.val))}</strong></div>`)
            .join("")}
        </div>

        <figure class="map-figure">
          <div class="map-figure-frame">
            <img src="${esc(imgSrc)}" alt="${esc(t(L.mapPlate.caption))}" loading="lazy" />
          </div>
          <figcaption>
            <strong>${esc(t(u.onTheMap))}:</strong> ${esc(t(L.mapPlate.caption))}
            <div style="margin-top:6px;">${
              L.mapPlate.sourceUrl
                ? `<a href="${esc(L.mapPlate.sourceUrl)}" target="_blank" rel="noopener">${esc(typeof L.mapPlate.credit === "string" ? L.mapPlate.credit : t(L.mapPlate.credit))} ↗</a>`
                : `<span>${esc(typeof L.mapPlate.credit === "string" ? L.mapPlate.credit : t(L.mapPlate.credit))}</span>`
            }</div>
          </figcaption>
        </figure>

        <div class="lesson-prose">
          ${paras.map((par) => `<p>${esc(par)}</p>`).join("")}
        </div>

        ${deepDiveHTML}

        <div class="daily-box">
          <h3>${esc(t(u.dailyLife))}</h3>
          <p>${esc(t(L.dailyLife))}</p>
        </div>

        <div class="voice-quote">
          <small>${esc(t(u.primaryVoice))}</small>
          <blockquote>“${esc(t(L.primaryVoice.quote))}”</blockquote>
          <cite>, ${esc(t(L.primaryVoice.speaker))} · <a href="${esc(L.primaryVoice.sourceUrl)}" target="_blank" rel="noopener">Source ↗</a></cite>
        </div>

        ${conflictsHTML}

        <details class="notes-panel" ${noteText.trim() ? "open" : ""}>
          <summary>
            <span>${bn ? "✎ আমার ব্যক্তিগত নোট (ব্রাউজারে স্বয়ংক্রিয়ভাবে সংরক্ষিত)" : "✎ My Personal Study Notes (auto-saved in browser)"}</span>
            <span style="font-size:11.5px;color:var(--muted);">${noteText.trim() ? `${noteText.length} chars` : (bn ? "লিখতে ক্লিক করুন" : "Click to jot notes")}</span>
          </summary>
          <textarea id="lessonNoteInput" placeholder="${bn ? "আপনার প্রশ্ন, তুলনা, উৎস-সংকেত বা শ্রেণিকক্ষের নোট এখানে লিখুন..." : "Jot down questions, comparisons, citations, or classroom reflections here..."}">${esc(noteText)}</textarea>
          <div class="notes-meta">
            <span id="noteSaveStatus">${noteText.trim() ? (bn ? "সংরক্ষিত আছে।" : "Saved locally.") : (bn ? "শুধু আপনার ব্রাউজারেই থাকবে; JSON ব্যাকআপে যুক্ত হবে।" : "Stored privately in this browser and included in JSON backups.")}</span>
            <a href="${p}index.html#/progress">${bn ? "সব নোট ও ব্যাকআপ →" : "All notes & backup →"}</a>
          </div>
        </details>

        <section class="quiz-box">
          <h3>${esc(t(u.quizTitle))}</h3>
          ${quizHTML}
        </section>

        <section>
          <h3 style="margin-bottom:6px;">${esc(t(u.furtherReading))}</h3>
          <div class="reading-list">
            ${L.readings
              .map(
                (r) =>
                  `<a class="reading-item" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)} <span>Open ↗</span></a>`
              )
              .join("")}
          </div>
        </section>

        <div class="lesson-foot">
          <div>${prev ? `<a class="btn btn-ghost btn-sm" href="${p}index.html#/lesson/${prev.slug}">${esc(t(u.prevLesson))}</a>` : ""}</div>
          <button type="button" class="btn ${isDone ? "btn-ghost" : "btn-primary"}" id="markDoneBtn">
            ${isDone ? esc(t(u.markedComplete)) : esc(t(u.markComplete))}
          </button>
          <div>${next ? `<a class="btn btn-primary btn-sm" href="${p}index.html#/lesson/${next.slug}">${esc(t(u.nextLesson))}</a>` : `<a class="btn btn-ghost btn-sm" href="${p}index.html#/syllabus">${bn ? "PDF পাঠ্যক্রম তৈরি →" : "Build Syllabus PDF →"}</a>`}</div>
        </div>
      </article>`;

    $("#bookmarkBtn").addEventListener("click", () => {
      const pos = state.bookmarks.indexOf(L.slug);
      if (pos >= 0) {
        state.bookmarks.splice(pos, 1);
        showToast(bn ? "বুকমার্ক সরানো হয়েছে" : "Bookmark removed");
      } else {
        state.bookmarks.push(L.slug);
        showToast(bn ? "বুকমার্কে সংরক্ষিত হয়েছে" : "Saved to bookmarks");
      }
      saveStore();
      renderTopbar(p);
      renderLesson(L.slug, p);
    });

    $("#printLessonBtn").addEventListener("click", () => {
      if (window.print) window.print();
    });

    $("#copyLinkBtn").addEventListener("click", () => {
      const share =
        (document.body.dataset.page || "home") === "lesson"
          ? `${location.origin}${location.pathname}`
          : `${location.origin}${location.pathname}#/lesson/${L.slug}`;
      if (navigator.clipboard) navigator.clipboard.writeText(share).catch(() => {});
      $("#copyLinkBtn").textContent = t(u.copied);
      setTimeout(() => {
        const b = $("#copyLinkBtn");
        if (b) b.textContent = t(u.shareLink);
      }, 1800);
    });

    const noteEl = $("#lessonNoteInput");
    if (noteEl) {
      noteEl.addEventListener("input", () => {
        const val = noteEl.value.slice(0, 8000);
        if (val.trim()) state.notes[L.slug] = val;
        else delete state.notes[L.slug];
        saveStore();
        const statusEl = $("#noteSaveStatus");
        if (statusEl) statusEl.textContent = bn ? "এই মুহূর্তে সংরক্ষিত হয়েছে।" : "Saved just now.";
      });
    }

    $("#markDoneBtn").addEventListener("click", () => {
      const pos = state.completed.indexOf(L.slug);
      if (pos >= 0) state.completed.splice(pos, 1);
      else {
        state.completed.push(L.slug);
        if (!state.progress[L.slug]) state.progress[L.slug] = { scrollPct: 100, visits: 1, lastTs: new Date().toISOString() };
        else state.progress[L.slug].scrollPct = 100;
      }
      saveStore();
      renderTopbar(p);
      renderLesson(L.slug, p);
    });

    $("#app").querySelectorAll(".q-item").forEach((box) => {
      const qi = Number(box.dataset.qi);
      box.querySelectorAll("[data-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.quizAnswers[`${L.slug}:${qi}`] = Number(btn.dataset.pick);
          saveStore();
          renderLesson(L.slug, p);
        });
      });
    });

    if (pendingResume && pendingResume.slug === L.slug) {
      const targetPct = pendingResume.scrollPct;
      pendingResume = null;
      setTimeout(() => {
        const maxScroll = Math.max(0, (document.documentElement.scrollHeight || 0) - (window.innerHeight || 0));
        if (maxScroll > 0 && targetPct > 2) {
          window.scrollTo({ top: Math.round((targetPct / 100) * maxScroll), behavior: "smooth" });
          showToast(bn ? `${targetPct}% অবস্থান থেকে খোলা হয়েছে` : `Resumed at ${targetPct}%`);
        }
      }, 60);
    }

    if (window.FBC_EXT && window.FBC_EXT.enhanceLesson) {
      window.FBC_EXT.enhanceLesson({ lesson: L, prefix: p, state, t, esc, showToast });
    }
  }

  /* ---------- CUSTOM PRINTABLE PDF SYLLABUS & TEACHER'S GUIDE ---------- */
  function sylWeekLabel(idx, pacing, outLang) {
    const bn = outLang === "bn";
    if (pacing === "self") return bn ? `পাঠ ${bnDigits(idx + 1)}` : `Unit ${idx + 1}`;
    if (pacing === "4w") return bn ? `সেশন ${bnDigits(Math.min(4, Math.floor(idx / 2) + 1))}` : `Session ${Math.min(4, Math.floor(idx / 2) + 1)}`;
    if (pacing === "14w") {
      const wk = Math.min(14, Math.round((idx * 13) / Math.max(1, (state.syllabusPreset.selected.length || 1) - 1)) + 1);
      return bn ? `সপ্তাহ ${bnDigits(wk)}` : `Week ${wk}`;
    }
    return bn ? `সপ্তাহ ${bnDigits(idx + 1)}` : `Week ${idx + 1}`;
  }

  function getSylPacks() {
    const all = LESSONS.map((l) => l.slug);
    return [
      {
        id: "reader",
        title: { bn: "দ্রুত পাঠ প্যাক", en: "Quick Reader" },
        sub: { bn: "সংক্ষিপ্ত সার · কুইজ ছাড়া", en: "Story summary · no quiz" },
        badge: { bn: "সাধারণ", en: "Light" },
        cfg: {
          mode: "curious",
          audience: "general",
          pacing: "self",
          template: "academic",
          selected: all.slice(),
          include: {
            cover: true, facts: true, prose: true, daily: false,
            voice: true, conflicts: true, teacherGuide: false, quiz: false,
            answerKey: false, readings: true, glossary: false, myNotes: false,
          },
        },
      },
      {
        id: "teacher",
        title: { bn: "শিক্ষক ও শ্রেণিকক্ষ", en: "Classroom & Teacher" },
        sub: { bn: "পূর্ণ পাঠ · প্রশ্ন ও উত্তরমালা", en: "Full guide · prompts & key" },
        badge: { bn: "প্রস্তাবিত", en: "Popular" },
        cfg: {
          mode: "deepdive",
          audience: "school",
          pacing: "9w",
          template: "broadsheet",
          selected: all.slice(),
          include: {
            cover: true, facts: true, prose: true, daily: false,
            voice: true, conflicts: true, teacherGuide: true, quiz: true,
            answerKey: true, readings: true, glossary: true, myNotes: false,
          },
        },
      },
      {
        id: "worksheet",
        title: { bn: "কুইজ ওয়ার্কশিট", en: "Quiz Worksheet" },
        sub: { bn: "কালি-সাশ্রয়ী · উত্তরমালা ছাড়া", en: "Ink-saver · student copy" },
        badge: { bn: "প্রিন্ট", en: "Student" },
        cfg: {
          mode: "curious",
          audience: "school",
          pacing: "9w",
          template: "worksheet",
          selected: all.slice(),
          include: {
            cover: false, facts: true, prose: false, daily: false,
            voice: false, conflicts: false, teacherGuide: false, quiz: true,
            answerKey: false, readings: false, glossary: false, myNotes: false,
          },
        },
      },
      {
        id: "seminar",
        title: { bn: "বিশ্ববিদ্যালয় সেমিনার", en: "University Seminar" },
        sub: { bn: "গবেষণা স্তর · ১৪ সপ্তাহ", en: "Research depth · 14 weeks" },
        badge: { bn: "গভীর", en: "Seminar" },
        cfg: {
          mode: "scholarly",
          audience: "university",
          pacing: "14w",
          template: "academic",
          selected: all.slice(),
          include: {
            cover: true, facts: true, prose: true, daily: true,
            voice: true, conflicts: true, teacherGuide: true, quiz: true,
            answerKey: true, readings: true, glossary: true, myNotes: true,
          },
        },
      },
    ];
  }

  function detectActivePack(cfg, packs) {
    for (const pk of packs) {
      const p = pk.cfg;
      const audMatch = cfg.audience === p.audience || (pk.id === "teacher" && cfg.audience === "general");
      if (
        cfg.mode === p.mode &&
        audMatch &&
        cfg.pacing === p.pacing &&
        cfg.template === p.template &&
        Object.keys(p.include).every((k) => Boolean(cfg.include[k]) === Boolean(p.include[k]))
      ) {
        return pk.id;
      }
    }
    return "";
  }

  function sylEstimateText(selectedSlugs, bn) {
    const mins = LESSONS.filter((l) => selectedSlugs.includes(l.slug)).reduce(
      (sum, l) => sum + (parseInt(String((l.readTime && l.readTime.en) || ""), 10) || 0),
      0
    );
    if (!mins) return "";
    if (bn) return `~${bnDigits(mins)} মি.`;
    return `~${mins} min`;
  }

  function bilingualText(obj, outLang) {
    if (!obj) return "";
    if (typeof obj === "string") return esc(obj);
    if (outLang === "both") {
      if (obj.bn && obj.en && obj.bn !== obj.en) return `${esc(obj.en)}<br/><span style="color:#4b4036;">${esc(obj.bn)}</span>`;
      return esc(obj.en || obj.bn || "");
    }
    return esc(t(obj, outLang === "bn" ? "bn" : "en"));
  }

  function buildTeacherPrompts(L, outLang, audience) {
    const bn = outLang === "bn";
    const firstConflict = (L.conflicts || [])[0];
    const items = [];
    if (bn) {
      items.push(`প্রারম্ভিক আলোচনা: “${t(L.bigQuestion, "bn")}”`);
      if (firstConflict) {
        items.push(`উৎস-তুলনা অনুশীলনী: “${t(firstConflict.title, "bn")}”-এর প্রতিটি পক্ষ কোন ধরনের প্রমাণের ওপর নির্ভর করছে এবং কী বাদ দিচ্ছে?`);
      }
      items.push(`মানবিক প্রেক্ষাপট: এই অধ্যায়ের দৈনন্দিন জীবনের অভিজ্ঞতা কীভাবে রাজদরবার বা সরকারি বিবরণের চিত্রটিকে বদলে দেয়?`);
      if (audience === "university") {
        items.push(`সেমিনার রাইটিং: প্রদত্ত প্রাথমিক সূত্র (${L.primaryVoice.speaker.bn || L.primaryVoice.speaker.en}) থেকে একটি যুক্তির শক্তি ও একটি সীমাবদ্ধতা ৪০০ শব্দে বিশ্লেষণ করুন।`);
      }
    } else {
      items.push(`Opening discussion: “${t(L.bigQuestion, "en")}”`);
      if (firstConflict) {
        items.push(`Source-comparison task: In “${t(firstConflict.title, "en")}”, what type of evidence powers each viewpoint, and what silence or bias does it carry?`);
      }
      items.push(`Everyday lens: How does this chapter's daily-life evidence challenge elite chronicles or state summaries?`);
      if (audience === "university") {
        items.push(`Seminar memo (400 words): Evaluate one strength and one blind spot in the primary voice (${t(L.primaryVoice.speaker, "en")}).`);
      }
    }
    return items;
  }

  function generateSyllabusPaperHTML(cfg) {
    const outLang = cfg.lang === "match" ? state.lang : cfg.lang;
    const bn = outLang === "bn";
    const selectedLessons = LESSONS.filter((l) => cfg.selected.includes(l.slug));
    const modeObj = SITE.modes.find((m) => m.id === cfg.mode) || SITE.modes[1];
    const audienceLabel = {
      general: bn ? "সাধারণ পাঠক / স্ব-শিক্ষা" : "General Reader / Self-Study",
      school: bn ? "স্কুল-কলেজ শ্রেণিকক্ষ" : "High School / College Classroom",
      university: bn ? "বিশ্ববিদ্যালয় সেমিনার" : "University Seminar",
    }[cfg.audience];
    const pacingLabel = {
      self: bn ? "নিজস্ব গতিতে পাঠ" : "Self-Paced Reading Plan",
      "4w": bn ? "৪-সেশনের সংক্ষিপ্ত কোর্স" : "4-Session Crash Course",
      "9w": bn ? "৯-সপ্তাহের পাঠক্রম" : "9-Week Term Schedule",
      "14w": bn ? "১৪-সপ্তাহের সেমিস্টার" : "14-Week Full Semester",
    }[cfg.pacing];

    const docTitle = cfg.title.trim() || (bn ? "মুক্ত বাংলার ইতিবৃত্ত: কাস্টম পাঠ্যক্রম ও শিক্ষক সহায়িকা" : "Free Bengal Chronicle: Custom Syllabus & Teacher's Guide");
    const docSub = bn
      ? "বাংলা ও বাংলাদেশের প্রমাণভিত্তিক, বহুমাত্রিক ইতিহাস পাঠ্যক্রম"
      : "An evidence-first, multi-perspective course packet on Bengal & Bangladesh";

    if (!selectedLessons.length) {
      return `<div class="syl-cover"><h1>${esc(docTitle)}</h1><p>${bn ? "অনুগ্রহ করে সেটিংস থেকে অন্তত একটি অধ্যায় নির্বাচন করুন।" : "Please select at least one chapter from Settings to generate your printable syllabus."}</p></div>`;
    }

    const answerKeyEntries = [];
    const yrStr = String(new Date().getFullYear());

    const coverHTML = cfg.include.cover
      ? `
      <div class="syl-cover">
        <div class="syl-cover-kicker">${bn ? "মুক্ত বাংলার ইতিবৃত্ত · প্রিন্টযোগ্য পাঠ্যক্রম" : "Free Bengal Chronicle · Printable Course Packet"}</div>
        <h1>${esc(docTitle)}</h1>
        <p class="syl-cover-sub">${esc(docSub)}</p>
        <div class="syl-meta-grid">
          <div><b>${bn ? "প্রতিষ্ঠান:" : "Institution:"}</b> ${esc(cfg.institution || (bn ? "স্বাধীন পাঠ / শ্রেণিকক্ষ" : "Independent / Open Classroom"))}</div>
          <div><b>${bn ? "শিক্ষক / পাঠক:" : "Instructor / Reader:"}</b> ${esc(cfg.instructor || (bn ? "নির্ধারিত নয়" : "Self-directed"))}</div>
          <div><b>${bn ? "মেয়াদ:" : "Term / Dates:"}</b> ${esc(cfg.term || (bn ? bnDigits(yrStr) : yrStr))}</div>
          <div><b>${bn ? "পর্যায়:" : "Audience:"}</b> ${esc(audienceLabel)}</div>
          <div><b>${bn ? "পাঠের স্তর:" : "Reading Mode:"}</b> ${esc(t(modeObj.label, bn ? "bn" : "en"))}</div>
          <div><b>${bn ? "সূচি:" : "Pacing:"}</b> ${esc(pacingLabel)} (${bn ? bnDigits(selectedLessons.length) : selectedLessons.length} ${bn ? "অধ্যায়" : "chapters"})</div>
        </div>
        ${cfg.welcome.trim() ? `<p style="margin:14px 0 0;font-size:13px;white-space:pre-wrap;">${esc(cfg.welcome)}</p>` : ""}
        <div class="syl-method">
          <strong>${bn ? "সম্পাদনা ও পাঠনীতি:" : "Editorial & Teaching Method:"}</strong>
          ${bn
            ? "কোনো একক রাজদরবারি নথি, ঔপনিবেশিক জরিপ কিংবা আধুনিক অর্থনৈতিক মডেলকে চূড়ান্ত সত্য ধরা হয়নি। প্রতিটি অধ্যায়ে প্রমাণ, সীমাবদ্ধতা ও প্রতিদ্বন্দ্বী মতামত পাশাপাশি রাখা হয়েছে যাতে শিক্ষার্থীরা নিজেই বিচার করতে শেখে।"
            : "No single chronicle, colonial ledger, state estimate, or academic model is treated as unquestionable gospel. Every module sets surviving evidence beside silences and competing perspectives so learners practice independent judgment."}
        </div>
        <table class="syl-toc">
          <thead><tr><th>${bn ? "সময়" : "Schedule"}</th><th>${bn ? "অধ্যায়" : "Module"}</th><th>${bn ? "কাল" : "Period"}</th><th>${bn ? "পাঠকাল" : "Est. Time"}</th></tr></thead>
          <tbody>
            ${selectedLessons
              .map(
                (L, i) => `
              <tr>
                <td><strong>${esc(sylWeekLabel(i, cfg.pacing, outLang))}</strong></td>
                <td>${bn ? bnDigits(L.num) : L.num}. ${bilingualText(L.title, outLang)}</td>
                <td>${esc(t(L.period, bn ? "bn" : "en"))}</td>
                <td>${esc(t(L.readTime, bn ? "bn" : "en"))}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`
      : "";

    const modulesHTML = selectedLessons
      .map((L, i) => {
        const wk = sylWeekLabel(i, cfg.pacing, outLang);
        const modeParasEN = (L.narrative[cfg.mode] || L.narrative.deepdive).en || [];
        const modeParasBN = (L.narrative[cfg.mode] || L.narrative.deepdive).bn || [];
        const customNote = (cfg.customNotes[L.slug] || "").trim();
        const savedUserNote = (state.notes[L.slug] || "").trim();

        let proseHTML = "";
        if (cfg.include.prose) {
          if (outLang === "both") {
            proseHTML = `<div class="syl-prose">${modeParasEN.map((par, pi) => `<p>${esc(par)}</p>${modeParasBN[pi] ? `<p style="color:#3e352c;">${esc(modeParasBN[pi])}</p>` : ""}`).join("")}</div>`;
          } else {
            const list = outLang === "bn" ? modeParasBN : modeParasEN;
            proseHTML = `<div class="syl-prose">${list.map((par) => `<p>${esc(par)}</p>`).join("")}</div>`;
          }
        } else {
          proseHTML = `<p style="font-size:12.6px;color:#3d342a;">${bilingualText(L.subtitle, outLang)}</p>`;
        }

        const factsHTML = cfg.include.facts
          ? `<table class="syl-facts">${L.quickFacts
              .map((f) => `<tr><td>${bilingualText(f.label, outLang)}</td><td>${bilingualText(f.val, outLang)}</td></tr>`)
              .join("")}</table>`
          : "";

        const dailyHTML = cfg.include.daily
          ? `<p style="font-size:12.4px;"><strong>${bn ? "দৈনন্দিন জীবন:" : "Daily Life:"}</strong> ${bilingualText(L.dailyLife, outLang)}</p>`
          : "";

        const voiceHTML = cfg.include.voice
          ? `<div class="syl-voice">“${bilingualText(L.primaryVoice.quote, outLang)}”<cite>, ${bilingualText(L.primaryVoice.speaker, outLang)}</cite></div>`
          : "";

        const conflictsHTML = cfg.include.conflicts
          ? (L.conflicts || [])
              .map(
                (c) => `
              <div class="syl-conflict">
                <h4>⚖ ${bilingualText(c.title, outLang)}</h4>
                <div class="syl-vp-row">
                  ${c.viewpoints
                    .map((vp) => `<div><b>${bilingualText(vp.label, outLang)}</b><span>${bilingualText(vp.text, outLang)}</span></div>`)
                    .join("")}
                </div>
              </div>`
              )
              .join("")
          : "";

        const teacherPrompts = cfg.include.teacherGuide ? buildTeacherPrompts(L, outLang, cfg.audience) : [];
        const teacherHTML = cfg.include.teacherGuide
          ? `<div class="syl-teacher">
              <h4>${bn ? "শিক্ষক সহায়িকা ও আলোচনা প্রশ্ন" : "Teacher's Guide & Discussion Prompts"}</h4>
              <ul>${teacherPrompts.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
            </div>`
          : "";

        let quizHTML = "";
        if (cfg.include.quiz && (L.quiz || []).length) {
          const letters = ["A", "B", "C", "D"];
          quizHTML = `<div class="syl-quiz">
            <h4>${bn ? "মূল্যায়ন কুইজ / ওয়ার্কশিট" : "Comprehension Check / Worksheet"}</h4>
            ${L.quiz
              .map((item, qi) => {
                answerKeyEntries.push({
                  mod: bn ? bnDigits(L.num) : L.num,
                  qNum: qi + 1,
                  ans: letters[item.answer] || String(item.answer + 1),
                  explain: t(item.explain, bn ? "bn" : "en"),
                });
                const blankLines = cfg.template === "worksheet"
                  ? `<div class="syl-write-lines"><span>${bn ? "উত্তর / ব্যাখ্যা:" : "Answer / Reasoning:"}</span><i></i><i></i></div>`
                  : "";
                return `<div class="syl-q-item"><strong>${bn ? bnDigits(qi + 1) : qi + 1}.</strong> ${bilingualText(item.q, outLang)}
                  <ol class="syl-q-opts">${item.options.map((opt) => `<li>${bilingualText(opt, outLang)}</li>`).join("")}</ol>
                  ${blankLines}
                </div>`;
              })
              .join("")}
          </div>`;
        }

        const readingsHTML =
          cfg.include.readings && (L.readings || []).length
            ? `<div style="font-size:11.6px;"><strong>${bn ? "সহায়ক মুক্ত পাঠ:" : "Open-Access Readings:"}</strong>
               <ul class="syl-readings">${L.readings.map((r) => `<li>${esc(r.title)}, <span style="word-break:break-all;color:#4f453b;">${esc(r.url)}</span></li>`).join("")}</ul></div>`
            : "";

        return `
        <section class="syl-mod">
          <div class="syl-mod-head">
            <span class="syl-mod-kicker">${esc(wk)} · ${bn ? "অধ্যায়" : "Module"} ${bn ? bnDigits(L.num) : L.num} · ${esc(t(L.period, bn ? "bn" : "en"))}</span>
            <span style="font-size:11px;color:#574c40;">${esc(t(L.readTime, bn ? "bn" : "en"))}</span>
          </div>
          <h2>${bilingualText(L.title, outLang)}</h2>
          <div class="syl-bq"><strong>${bn ? "মূল প্রশ্ন:" : "Big Question:"}</strong> ${bilingualText(L.bigQuestion, outLang)}</div>
          ${customNote ? `<div class="syl-custom-note"><strong>${bn ? "কোর্স নির্দেশনা:" : "Instructor Note:"}</strong> ${esc(customNote)}</div>` : ""}
          ${factsHTML}
          ${proseHTML}
          ${dailyHTML}
          ${voiceHTML}
          ${conflictsHTML}
          ${teacherHTML}
          ${cfg.include.myNotes && savedUserNote ? `<div class="syl-custom-note"><strong>${bn ? "আমার সংরক্ষিত নোট:" : "My Saved Study Note:"}</strong> <span style="white-space:pre-wrap;">${esc(savedUserNote)}</span></div>` : ""}
          ${quizHTML}
          ${readingsHTML}
        </section>`;
      })
      .join("");

    const glossaryHTML = cfg.include.glossary
      ? `<section class="syl-appendix">
          <h2>${bn ? "পরিশিষ্ট ক, মূল পরিভাষা" : "Appendix A, Key Glossary"}</h2>
          <table class="syl-facts">${SITE.glossary
            .map((g) => `<tr><td>${bilingualText(g.term, outLang)}</td><td>${bilingualText(g.def, outLang)}</td></tr>`)
            .join("")}</table>
        </section>`
      : "";

    const answerKeyHTML =
      cfg.include.quiz && cfg.include.answerKey && answerKeyEntries.length
        ? `<section class="syl-appendix page-break-before">
            <h2>${bn ? "পরিশিষ্ট খ, শিক্ষক উত্তরমালা ও ব্যাখ্যা" : "Appendix B, Quiz Answer Key & Explanations"}</h2>
            <p style="font-size:11.6px;color:#574c40;margin:0 0 10px;">${bn ? "শিক্ষার্থীদের হাতে কেবল ওয়ার্কশিট দিতে চাইলে প্রিন্ট করার সময় এই শেষ পৃষ্ঠাটি বাদ দিন।" : "Tip: exclude this final page when printing student-only worksheets."}</p>
            ${answerKeyEntries
              .map(
                (a) => `<div class="syl-key-item"><strong>${bn ? `অধ্যায় ${a.mod}, প্রশ্ন ${bnDigits(a.qNum)}: ${a.ans}` : `Module ${a.mod}, Q${a.qNum}: ${a.ans}`}</strong>, ${esc(a.explain)}</div>`
              )
              .join("")}
          </section>`
        : "";

    return `
      ${coverHTML}
      ${modulesHTML}
      ${glossaryHTML}
      ${answerKeyHTML}
      <div class="syl-paper-foot">
        <span>Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত (CC BY-SA 4.0)</span>
        <span>${esc(GITHUB_REPO_URL)} · ${new Date().toISOString().slice(0, 10)}</span>
      </div>`;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderSyllabus(prefix) {
    currentView = "syllabus";
    activeLessonSlug = null;
    const p = prefix || "./";
    const bn = state.lang === "bn";
    const cfg = sanitizeSyllabus(state.syllabusPreset);
    state.syllabusPreset = cfg;
    const packs = getSylPacks();
    const activePack = detectActivePack(cfg, packs);
    const fmtNum = (n) => (bn ? bnDigits(n) : String(n));
    const badgeText = () => {
      const est = sylEstimateText(cfg.selected, bn);
      return `${fmtNum(cfg.selected.length)}/${fmtNum(LESSONS.length)} ${bn ? "অধ্যায় নির্বাচিত" : "chapters selected"}${est ? ` · ${est}` : ""}`;
    };
    const renderNotesInputsHTML = () => {
      const selLessons = LESSONS.filter((l) => cfg.selected.includes(l.slug));
      if (!selLessons.length) {
        return `<p class="syl-empty-hint">${bn ? "অধ্যায় নির্বাচন করলে এখানে প্রতিটি অধ্যায়ের আলাদা শিক্ষক নোট যোগ করতে পারবেন।" : "Select chapters above to add optional per-chapter instructor notes."}</p>`;
      }
      return selLessons
        .map(
          (L) => `<div class="syl-note-row">
            <label for="sNote_${L.slug}">${fmtNum(L.num)}. ${esc(t(L.title))}</label>
            <input class="syl-note-input" id="sNote_${L.slug}" type="text" data-modnote="${L.slug}" value="${esc(cfg.customNotes[L.slug] || "")}" placeholder="${bn ? "ঐচ্ছিক শিক্ষক নোট..." : "Optional instructor note..."}" />
          </div>`
        )
        .join("");
    };
    const langChoices = [
      ["match", bn ? "বর্তমান ভাষা" : "Match Site"],
      ["en", "English"],
      ["bn", "বাংলা"],
      ["both", bn ? "দ্বিভাষিক" : "EN + বাংলা"],
    ];

    const app = $("#app");
    app.innerHTML = `
      <div class="wrap syl-wrap">
        <div class="syl-header-chrome">
          <span class="sec-kicker">${bn ? "শিক্ষক ও পাঠকের প্রিন্ট টুল" : "Teacher & Reader Packet Builder"}</span>
          <h1 style="font-size:clamp(25px,3.4vw,38px);margin:4px 0 8px;">
            ${bn ? "কাস্টম প্রিন্টযোগ্য PDF পাঠ্যক্রম ও শিক্ষক সহায়িকা" : "Custom Printable PDF Syllabus & Teacher's Guide"}
          </h1>
          <p class="sec-sub">${bn
            ? "একটি রেডি প্যাক বেছে নিন, প্রয়োজনে ভাষা ও অধ্যায় পাল্টে নিন, তারপর সঙ্গে সঙ্গে A4 PDF হিসেবে প্রিন্ট বা HTML ডাউনলোড করুন।"
            : "Pick a ready pack, tweak language or chapters, and save straight to A4 PDF or HTML."}</p>
        </div>

        <div class="syl-toolbar">
          <div class="syl-toolbar-btns">
            <a class="btn btn-sm btn-ghost" href="${p}index.html#/">${bn ? "← নীড়পাতায় ফিরুন" : "← Back to Home"}</a>
            <button type="button" class="btn btn-sm btn-primary" id="sylPrintBtn">${bn ? "প্রিন্ট / PDF সংরক্ষণ" : "Print / Save as PDF"}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="sylDownloadBtn">${bn ? "HTML ডাউনলোড" : "Download HTML"}</button>
          </div>
          <span class="syl-count-badge" id="sylCountBadge">${badgeText()}</span>
        </div>

        <section class="syl-packs-bar" aria-label="${bn ? "রেডি প্যাক নির্বাচন" : "Ready-made packet presets"}">
          <div class="syl-packs-label">${bn ? "ধাপ ১: এক ক্লিকে রেডি প্যাক বেছে নিন" : "Step 1: Pick a one-click ready pack"}</div>
          <div class="syl-packs-grid">
            ${packs
              .map(
                (pk) => `<button type="button" class="syl-pack ${activePack === pk.id ? "active" : ""}" data-pack="${pk.id}" aria-pressed="${activePack === pk.id}">
                  <span class="syl-pack-top"><strong>${esc(t(pk.title))}</strong><em>${esc(t(pk.badge))}</em></span>
                  <small>${esc(t(pk.sub))}</small>
                </button>`
              )
              .join("")}
          </div>
        </section>

        <div class="syl-mobile-tabs" role="tablist" aria-label="${bn ? "সেটিংস ও প্রিভিউ" : "Settings and preview"}">
          <button type="button" role="tab" data-syltab="settings" aria-selected="${sylMobileTab === "settings"}" class="${sylMobileTab === "settings" ? "active" : ""}">
            ${bn ? "সেটিংস" : "Settings"}
          </button>
          <button type="button" role="tab" data-syltab="preview" aria-selected="${sylMobileTab === "preview"}" class="${sylMobileTab === "preview" ? "active" : ""}">
            ${bn ? "প্রিভিউ" : "Preview"} (<span id="sylTabCount">${fmtNum(cfg.selected.length)}</span>)
          </button>
        </div>

        <div class="syl-layout is-tab-${sylMobileTab}" id="sylLayout">
          <aside class="syl-controls" aria-label="${bn ? "পাঠ্যক্রম সেটিংস" : "Syllabus configuration"}">
            <div class="syl-sec">
              <h4>${bn ? "১. PDF ভাষা" : "1. Document Language"}</h4>
              <div class="syl-lang-seg" role="radiogroup" aria-label="${bn ? "PDF ভাষা" : "Document language"}">
                ${langChoices
                  .map(
                    ([val, label]) => `<button type="button" class="syl-pill-btn ${cfg.lang === val ? "active" : ""}" data-sylang="${val}" role="radio" aria-checked="${cfg.lang === val}">${label}</button>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="syl-sec">
              <h4>${bn ? "২. ডিজাইন টেমপ্লেট" : "2. Design Template"}</h4>
              <div class="tpl-picker" role="radiogroup" aria-label="${bn ? "প্রিন্ট টেমপ্লেট" : "Print template"}">
                <button type="button" class="tpl-opt ${cfg.template === "broadsheet" ? "active" : ""}" data-tpl="broadsheet" role="radio" aria-checked="${cfg.template === "broadsheet"}">
                  <span class="tpl-swatch sw-broadsheet" aria-hidden="true"></span>
                  <strong>${bn ? "ব্রডশিট" : "Broadsheet"}</strong>
                  <small>${bn ? "ঐতিহ্যবাহী" : "Serif"}</small>
                </button>
                <button type="button" class="tpl-opt ${cfg.template === "academic" ? "active" : ""}" data-tpl="academic" role="radio" aria-checked="${cfg.template === "academic"}">
                  <span class="tpl-swatch sw-academic" aria-hidden="true"></span>
                  <strong>${bn ? "একাডেমিক" : "Academic"}</strong>
                  <small>${bn ? "আধুনিক ক্লিন" : "Modern"}</small>
                </button>
                <button type="button" class="tpl-opt ${cfg.template === "worksheet" ? "active" : ""}" data-tpl="worksheet" role="radio" aria-checked="${cfg.template === "worksheet"}">
                  <span class="tpl-swatch sw-worksheet" aria-hidden="true"></span>
                  <strong>${bn ? "ওয়ার্কশিট" : "Worksheet"}</strong>
                  <small>${bn ? "কালি-সাশ্রয়ী" : "Ink-saver"}</small>
                </button>
              </div>
            </div>

            <div class="syl-sec">
              <div class="syl-sec-head">
                <h4>${bn ? "৩. অধ্যায় নির্বাচন" : "3. Chapters"}</h4>
                <span class="syl-mini-count" id="sylSideCount">${fmtNum(cfg.selected.length)}/${fmtNum(LESSONS.length)}</span>
              </div>
              <div class="syl-quick-btns">
                <button type="button" data-qsel="all">${bn ? "সব ৯" : "All 9"}</button>
                <button type="button" data-qsel="early">${bn ? "০১–০৩" : "01–03"}</button>
                <button type="button" data-qsel="colonial">${bn ? "০৪–০৬" : "04–06"}</button>
                <button type="button" data-qsel="modern">${bn ? "০৭–০৯" : "07–09"}</button>
                <button type="button" data-qsel="none">${bn ? "বাতিল" : "Clear"}</button>
              </div>
              <div class="syl-checks syl-chap-list">
                ${LESSONS.map((L) => {
                  const on = cfg.selected.includes(L.slug);
                  return `<label class="syl-chk"><input type="checkbox" data-modchk="${L.slug}" ${on ? "checked" : ""} /><span><strong>${fmtNum(L.num)}.</strong> ${esc(t(L.title))}</span></label>`;
                }).join("")}
              </div>
            </div>

            <details class="syl-more" id="sylMoreDetails" ${sylMoreOpen ? "open" : ""}>
              <summary>
                <strong>${bn ? "আরও কাস্টমাইজ করুন" : "More customization"}</strong>
                <small>${bn ? "কভার তথ্য, পাঠের স্তর, অংশ ও শিক্ষক নোট" : "Cover info, depth, sections & notes"}</small>
              </summary>
              <div class="syl-more-body">
                <div class="syl-subsec">
                  <h5>${bn ? "কভার তথ্য (ঐচ্ছিক)" : "Cover Details (optional)"}</h5>
                  <div class="syl-field"><label for="syTitle">${bn ? "কোর্স / শিরোনাম" : "Title"}</label><input id="syTitle" type="text" value="${esc(cfg.title)}" placeholder="${bn ? "যেমন: বাংলার ইতিহাস সেমিনার" : "e.g. Modern Bengal History Seminar"}" /></div>
                  <div class="syl-field"><label for="syInst">${bn ? "প্রতিষ্ঠান" : "Institution"}</label><input id="syInst" type="text" value="${esc(cfg.institution)}" placeholder="${bn ? "যেমন: ঢাকা বিশ্ববিদ্যালয় / পাঠচক্র" : "e.g. Dhaka University / Study Circle"}" /></div>
                  <div class="syl-field"><label for="syInstr">${bn ? "শিক্ষক / পাঠক" : "Instructor / Reader"}</label><input id="syInstr" type="text" value="${esc(cfg.instructor)}" placeholder="${bn ? "শিক্ষক বা পাঠকের নাম" : "Name"}" /></div>
                  <div class="syl-field"><label for="syTerm">${bn ? "মেয়াদ / তারিখ" : "Term / Dates"}</label><input id="syTerm" type="text" value="${esc(cfg.term)}" placeholder="${bn ? "যেমন: বসন্ত ২০২৭" : "e.g. Spring 2027"}" /></div>
                  <div class="syl-field"><label for="syWelcome">${bn ? "ভূমিকা / নির্দেশনা" : "Welcome / Assignment Note"}</label><textarea id="syWelcome" placeholder="${bn ? "শিক্ষার্থীদের জন্য নির্দেশনা..." : "Instructions, grading weights, or reading tips..."}">${esc(cfg.welcome)}</textarea></div>
                </div>

                <div class="syl-subsec">
                  <h5>${bn ? "পাঠের স্তর ও সময়সূচি" : "Depth, Audience & Pacing"}</h5>
                  <div class="syl-field"><label for="syMode">${bn ? "পাঠের স্তর" : "Reading Mode"}</label>
                    <select id="syMode">
                      ${SITE.modes.map((m) => `<option value="${m.id}" ${cfg.mode === m.id ? "selected" : ""}>${esc(t(m.label))}</option>`).join("")}
                    </select>
                  </div>
                  <div class="syl-field"><label for="syAud">${bn ? "উদ্দিষ্ট পাঠক" : "Audience"}</label>
                    <select id="syAud">
                      <option value="general" ${cfg.audience === "general" ? "selected" : ""}>${bn ? "সাধারণ পাঠক" : "General Reader"}</option>
                      <option value="school" ${cfg.audience === "school" ? "selected" : ""}>${bn ? "স্কুল / কলেজ" : "High School / College"}</option>
                      <option value="university" ${cfg.audience === "university" ? "selected" : ""}>${bn ? "বিশ্ববিদ্যালয় সেমিনার" : "University Seminar"}</option>
                    </select>
                  </div>
                  <div class="syl-field"><label for="syPace">${bn ? "সময়সূচি" : "Schedule Pacing"}</label>
                    <select id="syPace">
                      <option value="self" ${cfg.pacing === "self" ? "selected" : ""}>${bn ? "স্ব-গতি (পাঠ)" : "Self-Paced (Units)"}</option>
                      <option value="4w" ${cfg.pacing === "4w" ? "selected" : ""}>${bn ? "৪-সেশন কোর্স" : "4-Session Crash"}</option>
                      <option value="9w" ${cfg.pacing === "9w" ? "selected" : ""}>${bn ? "৯-সপ্তাহ" : "9-Week Term"}</option>
                      <option value="14w" ${cfg.pacing === "14w" ? "selected" : ""}>${bn ? "১৪-সপ্তাহ সেমিস্টার" : "14-Week Semester"}</option>
                    </select>
                  </div>
                </div>

                <div class="syl-subsec">
                  <h5>${bn ? "কোন অংশগুলো থাকবে" : "Sections to Include"}</h5>
                  <div class="syl-checks">
                    ${[
                      ["cover", bn ? "কভার পৃষ্ঠা ও সূচিপত্র" : "Cover Page & TOC"],
                      ["facts", bn ? "এক নজরে তথ্য ছক" : "Quick Facts Table"],
                      ["prose", bn ? "পূর্ণ পাঠ (বাদ দিলে সারসংক্ষেপ)" : "Full Prose (unchecked = outline only)"],
                      ["daily", bn ? "দৈনন্দিন জীবন বক্স" : "Daily Life Highlights"],
                      ["voice", bn ? "প্রাথমিক সূত্রের ভাষ্য" : "Primary Voices"],
                      ["conflicts", bn ? "বিতর্ক যাচাই বক্সসমূহ" : "Conflict Check Tables"],
                      ["teacherGuide", bn ? "শিক্ষক সহায়িকা ও আলোচনা প্রশ্ন" : "Teacher Discussion Prompts"],
                      ["quiz", bn ? "প্রিন্টযোগ্য কুইজ ওয়ার্কশিট" : "Printable Quiz Worksheets"],
                      ["answerKey", bn ? "আলাদা পৃষ্ঠায় উত্তরমালা" : "Separate Answer Key Appendix"],
                      ["readings", bn ? "মুক্ত পাঠের তালিকা" : "Open-Access Bibliography"],
                      ["glossary", bn ? "পরিশিষ্ট: মূল পরিভাষা" : "Glossary Appendix"],
                      ["myNotes", bn ? "আমার সংরক্ষিত নোট যুক্ত করুন" : "Include My Saved Study Notes"],
                    ]
                      .map(
                        ([k, label]) =>
                          `<label class="syl-chk"><input type="checkbox" data-inc="${k}" ${cfg.include[k] ? "checked" : ""} /><span>${label}</span></label>`
                      )
                      .join("")}
                  </div>
                </div>

                <div class="syl-subsec">
                  <h5>${bn ? "অধ্যায়ভিত্তিক শিক্ষক নোট" : "Per-Chapter Instructor Notes"}</h5>
                  <div id="sylNotesWrap">${renderNotesInputsHTML()}</div>
                </div>

                <div class="syl-subsec syl-preset-actions">
                  <button type="button" class="btn btn-sm btn-ghost" id="sylSaveBtn">${bn ? "প্রিসেট ব্রাউজারে সেভ" : "Save Preset"}</button>
                  <button type="button" class="btn btn-sm btn-ghost" id="sylResetBtn">${bn ? "ডিফল্ট সেটিংস" : "Reset Defaults"}</button>
                  <small>${bn ? "সব পরিবর্তন স্বয়ংক্রিয়ভাবে ব্রাউজারে সংরক্ষিত হয়।" : "Changes auto-save in your browser."}</small>
                </div>
              </div>
            </details>

            <button type="button" class="btn btn-primary syl-mobile-preview-cta" data-syltab="preview">
              ${bn ? "প্রিভিউ দেখুন ও PDF করুন →" : "Preview & Save PDF →"}
            </button>
          </aside>

          <div class="syl-paper-col">
            <div class="syl-paper tpl-${cfg.template}" id="sylPreview" aria-live="polite">
              ${generateSyllabusPaperHTML(cfg)}
            </div>
          </div>
        </div>
        ${window.FBC_EXT && window.FBC_EXT.renderExploreStrip ? window.FBC_EXT.renderExploreStrip(state, esc, p) : ""}
      </div>`;

    const syncPackHighlight = () => {
      const cur = detectActivePack(cfg, packs);
      app.querySelectorAll("[data-pack]").forEach((btn) => {
        const on = btn.dataset.pack === cur;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", String(on));
      });
    };

    const paintPreview = () => {
      const box = $("#sylPreview");
      if (box) {
        box.className = `syl-paper tpl-${cfg.template}`;
        box.innerHTML = generateSyllabusPaperHTML(cfg);
      }
      const badge = $("#sylCountBadge");
      if (badge) badge.textContent = badgeText();
      const sideCnt = $("#sylSideCount");
      if (sideCnt) sideCnt.textContent = `${fmtNum(cfg.selected.length)}/${fmtNum(LESSONS.length)}`;
      const tabCnt = $("#sylTabCount");
      if (tabCnt) tabCnt.textContent = fmtNum(cfg.selected.length);
      syncPackHighlight();
      state.syllabusPreset = cfg;
      saveStore();
    };
    const paintDebounced = () => {
      if (sylRenderTimer) clearTimeout(sylRenderTimer);
      sylRenderTimer = setTimeout(paintPreview, 120);
    };

    const bindModNotes = () => {
      app.querySelectorAll("[data-modnote]").forEach((inp) =>
        inp.addEventListener("input", () => {
          cfg.customNotes[inp.dataset.modnote] = inp.value.slice(0, 500);
          paintDebounced();
        })
      );
    };
    const refreshNotesWrap = () => {
      const wrap = $("#sylNotesWrap");
      if (!wrap) return;
      wrap.innerHTML = renderNotesInputsHTML();
      bindModNotes();
    };
    const syncChapterChecks = () => {
      app.querySelectorAll("[data-modchk]").forEach((chk) => {
        chk.checked = cfg.selected.includes(chk.dataset.modchk);
      });
      refreshNotesWrap();
    };

    const moreEl = $("#sylMoreDetails");
    if (moreEl) {
      moreEl.addEventListener("toggle", () => {
        sylMoreOpen = moreEl.open;
      });
    }

    app.querySelectorAll("[data-syltab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const next = btn.dataset.syltab === "preview" ? "preview" : "settings";
        sylMobileTab = next;
        const lay = $("#sylLayout");
        if (lay) lay.className = `syl-layout is-tab-${sylMobileTab}`;
        app.querySelectorAll(".syl-mobile-tabs [data-syltab]").forEach((tab) => {
          const on = tab.dataset.syltab === next;
          tab.classList.toggle("active", on);
          tab.setAttribute("aria-selected", String(on));
        });
        if (lay && window.innerWidth <= 1080) {
          lay.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      })
    );

    app.querySelectorAll("[data-pack]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const pk = packs.find((x) => x.id === btn.dataset.pack);
        if (!pk) return;
        cfg.mode = pk.cfg.mode;
        cfg.audience = pk.cfg.audience;
        cfg.pacing = pk.cfg.pacing;
        cfg.template = pk.cfg.template;
        cfg.selected = pk.cfg.selected.slice();
        cfg.include = Object.assign({}, pk.cfg.include);
        state.syllabusPreset = cfg;
        saveStore();
        renderSyllabus(p);
        showToast(bn ? `‘${pk.title.bn}’ প্যাক চালু হয়েছে` : `${pk.title.en} pack applied`);
      })
    );

    app.querySelectorAll("[data-sylang]").forEach((btn) =>
      btn.addEventListener("click", () => {
        cfg.lang = btn.dataset.sylang;
        app.querySelectorAll("[data-sylang]").forEach((x) => {
          const on = x.dataset.sylang === cfg.lang;
          x.classList.toggle("active", on);
          x.setAttribute("aria-checked", String(on));
        });
        paintPreview();
      })
    );

    app.querySelectorAll("[data-tpl]").forEach((btn) =>
      btn.addEventListener("click", () => {
        cfg.template = btn.dataset.tpl;
        app.querySelectorAll("[data-tpl]").forEach((x) => {
          const on = x.dataset.tpl === cfg.template;
          x.classList.toggle("active", on);
          x.setAttribute("aria-checked", String(on));
        });
        paintPreview();
      })
    );

    const bindVal = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("input", () => {
        cfg[key] = el.value;
        paintDebounced();
      });
      el.addEventListener("change", () => {
        cfg[key] = el.value;
        paintPreview();
      });
    };
    bindVal("#syTitle", "title");
    bindVal("#syInst", "institution");
    bindVal("#syInstr", "instructor");
    bindVal("#syTerm", "term");
    bindVal("#syMode", "mode");
    bindVal("#syAud", "audience");
    bindVal("#syPace", "pacing");
    bindVal("#syWelcome", "welcome");

    app.querySelectorAll("[data-qsel]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const g = btn.dataset.qsel;
        if (g === "all") cfg.selected = LESSONS.map((l) => l.slug);
        else if (g === "early") cfg.selected = LESSONS.slice(0, 3).map((l) => l.slug);
        else if (g === "colonial") cfg.selected = LESSONS.slice(3, 6).map((l) => l.slug);
        else if (g === "modern") cfg.selected = LESSONS.slice(6, 9).map((l) => l.slug);
        else cfg.selected = [];
        syncChapterChecks();
        paintPreview();
      })
    );
    app.querySelectorAll("[data-modchk]").forEach((chk) =>
      chk.addEventListener("change", () => {
        const slug = chk.dataset.modchk;
        if (chk.checked && !cfg.selected.includes(slug)) cfg.selected.push(slug);
        if (!chk.checked) cfg.selected = cfg.selected.filter((x) => x !== slug);
        refreshNotesWrap();
        paintPreview();
      })
    );
    bindModNotes();
    app.querySelectorAll("[data-inc]").forEach((chk) =>
      chk.addEventListener("change", () => {
        cfg.include[chk.dataset.inc] = chk.checked;
        paintPreview();
      })
    );

    $("#sylPrintBtn").addEventListener("click", () => {
      if (window.print) window.print();
    });
    $("#sylSaveBtn").addEventListener("click", () => {
      state.syllabusPreset = cfg;
      saveStore();
      showToast(bn ? "পাঠ্যক্রম প্রিসেট ব্রাউজারে সেভ হয়েছে" : "Syllabus preset saved in browser");
    });
    $("#sylResetBtn").addEventListener("click", () => {
      state.syllabusPreset = defaultSyllabusPreset();
      saveStore();
      renderSyllabus(p);
      showToast(bn ? "ডিফল্ট সেটিংস ফিরিয়ে আনা হয়েছে" : "Reset to default settings");
    });
    $("#sylDownloadBtn").addEventListener("click", () => {
      const body = generateSyllabusPaperHTML(cfg);
      const O = "<";
      const html = `${O}!DOCTYPE html>
${O}html lang="${cfg.lang === "bn" ? "bn" : "en"}">
${O}head>
${O}meta charset="UTF-8" />
${O}meta name="viewport" content="width=device-width,initial-scale=1.0" />
${O}title>${esc(cfg.title || "Free Bengal Chronicle, Syllabus")}${O}/title>
${O}style>
  @page { size: A4; margin: 14mm 13mm 16mm 13mm; }
  body { margin: 0; padding: 24px; background: #f7f2e7; font-family: Georgia, "Noto Serif Bengali", serif; color: #181410; }
  .syl-paper { max-width: 820px; margin: 0 auto; background: #fff; padding: 38px 42px; border: 1px solid #2b241d; line-height: 1.62; }
  .syl-cover { border-top: 4px double #1c1712; border-bottom: 4px double #1c1712; padding: 24px 6px; margin-bottom: 22px; page-break-after: always; }
  .syl-cover-kicker, .syl-mod-kicker { font-family: system-ui, sans-serif; font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #8c3a25; }
  .syl-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; font-family: system-ui, sans-serif; font-size: 12px; padding-top: 10px; border-top: 1px solid #d5cbb8; }
  .syl-method, .syl-bq { margin: 12px 0; padding: 8px 12px; background: #f7f3ea; border-left: 3px solid #1e4d3b; font-size: 12.6px; }
  .syl-toc, .syl-facts { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; }
  .syl-toc th, .syl-toc td { border-bottom: 1px solid #dfd7c7; padding: 5px 8px; text-align: left; }
  .syl-toc td:first-child { white-space: nowrap; }
  .syl-facts td { border: 1px solid #d5cbb8; padding: 4px 8px; }
  .syl-facts td:first-child { font-weight: 700; width: 32%; background: #f9f6f0; }
  .syl-mod { margin-top: 24px; padding-top: 14px; border-top: 2px solid #1c1712; }
  .syl-mod-head { display: flex; justify-content: space-between; }
  .syl-prose p { margin: 0 0 9px; font-size: 13px; text-align: justify; }
  .syl-voice { margin: 10px 0; padding: 8px 12px; border-left: 3px solid #8c3a25; background: #fbf8f3; font-size: 12.5px; break-inside: avoid; }
  .syl-voice cite { display: block; font-size: 11px; color: #574c40; margin-top: 3px; font-style: normal; }
  .syl-conflict { margin: 10px 0; padding: 10px 12px; border: 1.5px double #383028; break-inside: avoid; }
  .syl-vp-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; font-size: 11.4px; }
  .syl-vp-row > div { padding: 6px 8px; border: 1px solid #dfd7c7; }
  .syl-vp-row b { display: block; margin-bottom: 2px; }
  .syl-teacher { margin: 10px 0; padding: 9px 12px; background: #f1f6f3; border: 1px solid #b5cbc1; font-size: 12px; break-inside: avoid; }
  .syl-quiz { margin: 10px 0; padding: 9px 12px; border: 1px solid #c9bfae; font-size: 12.2px; break-inside: avoid; }
  .syl-custom-note { margin: 8px 0; padding: 7px 10px; border: 1px dashed #8c3a25; background: #fdf9f3; font-size: 12px; }
  .syl-appendix { margin-top: 24px; padding-top: 14px; border-top: 3px double #1c1712; }
  .page-break-before { page-break-before: always; }
  .syl-key-item { font-size: 11.6px; margin-bottom: 5px; border-bottom: 1px dotted #d5cbb8; padding-bottom: 4px; }
  .syl-paper-foot { margin-top: 24px; padding-top: 8px; border-top: 1px solid #c9bfae; font-size: 10.6px; color: #66594c; display: flex; justify-content: space-between; }
  .syl-paper.tpl-academic { font-family: "Inter", "Hind Siliguri", system-ui, sans-serif; border-color: #164e44; }
  .syl-paper.tpl-academic .syl-cover { border-top: 6px solid #123428; border-bottom: 1px solid #9db8ae; background: #f4f8f6; padding: 24px 20px; }
  .syl-paper.tpl-academic .syl-cover-kicker, .syl-paper.tpl-academic .syl-mod-kicker { color: #123428; }
  .syl-paper.tpl-academic .syl-mod { border-top: 1px solid #b5cbc1; }
  .syl-paper.tpl-academic .syl-bq, .syl-paper.tpl-academic .syl-method { background: #eef5f2; border-left-color: #123428; }
  .syl-paper.tpl-academic .syl-voice { background: #f7faf8; border-left-color: #2f7d69; }
  .syl-paper.tpl-worksheet { font-family: system-ui, "Noto Sans Bengali", sans-serif; border: 1.5px solid #222; color: #111; }
  .syl-paper.tpl-worksheet .syl-cover { border: 2px solid #111; background: #fff; page-break-after: auto; }
  .syl-paper.tpl-worksheet .syl-cover-kicker, .syl-paper.tpl-worksheet .syl-mod-kicker { color: #111; }
  .syl-paper.tpl-worksheet .syl-bq, .syl-paper.tpl-worksheet .syl-method, .syl-paper.tpl-worksheet .syl-voice, .syl-paper.tpl-worksheet .syl-teacher { background: #fff; border: 1px solid #333; border-left: 3px solid #111; }
  .syl-write-lines { margin-top: 6px; padding-top: 4px; font-size: 11px; color: #333; }
  .syl-write-lines i { display: block; height: 20px; border-bottom: 1px dotted #555; }
  @media print { body { background: #fff; padding: 0; } .syl-paper { border: none; padding: 0; max-width: none; } }
${O}/style>
${O}/head>
${O}body>${O}div class="syl-paper tpl-${cfg.template}">${body}${O}/div>${O}/body>
${O}/html>`;
      downloadFile(`free-bengal-chronicle-syllabus-${new Date().toISOString().slice(0, 10)}.html`, html, "text/html;charset=utf-8");
      showToast(bn ? "HTML প্যাক ডাউনলোড শুরু হয়েছে" : "Syllabus HTML downloaded");
    });
  }

  /* ---------- STUDY DESK & JSON EXPORT/IMPORT (#/progress) ---------- */
  function mergeBackups(base, incoming) {
    const out = sanitizeBackup(base);
    out.completed = [...new Set([...out.completed, ...incoming.completed])];
    out.bookmarks = [...new Set([...out.bookmarks, ...incoming.bookmarks])];
    out.quizAnswers = Object.assign({}, out.quizAnswers, incoming.quizAnswers);
    out.notes = Object.assign({}, out.notes);
    Object.keys(incoming.notes || {}).forEach((slug) => {
      if (!out.notes[slug]) out.notes[slug] = incoming.notes[slug];
      else if (out.notes[slug] !== incoming.notes[slug] && !out.notes[slug].includes(incoming.notes[slug])) {
        out.notes[slug] = `${out.notes[slug]}\n---\n${incoming.notes[slug]}`.slice(0, 8000);
      }
    });
    Object.keys(incoming.progress || {}).forEach((slug) => {
      const a = out.progress[slug];
      const b = incoming.progress[slug];
      if (!a) out.progress[slug] = b;
      else {
        out.progress[slug] = {
          scrollPct: Math.max(a.scrollPct, b.scrollPct),
          visits: a.visits + b.visits,
          lastTs: (b.lastTs || "") > (a.lastTs || "") ? b.lastTs : a.lastTs,
        };
      }
    });
    if (incoming.lastRead && (!out.lastRead || (incoming.lastRead.ts || "") > (out.lastRead.ts || ""))) {
      out.lastRead = incoming.lastRead;
    }
    if (incoming.syllabusPreset && (incoming.syllabusPreset.title || incoming.syllabusPreset.institution)) {
      out.syllabusPreset = incoming.syllabusPreset;
    }
    out.onboarded = true;
    return out;
  }

  function renderProgress(prefix) {
    currentView = "progress";
    activeLessonSlug = null;
    const p = prefix || "./";
    const app = $("#app");
    const bn = state.lang === "bn";
    const lessonBySlug = Object.fromEntries(LESSONS.map((l) => [l.slug, l]));
    const doneCount = LESSONS.filter((l) => state.completed.includes(l.slug)).length;
    const avgPct = LESSONS.length
      ? Math.round(
          LESSONS.reduce((sum, L) => {
            if (state.completed.includes(L.slug)) return sum + 100;
            return sum + (state.progress[L.slug] ? clampPct(state.progress[L.slug].scrollPct) : 0);
          }, 0) / LESSONS.length
        )
      : 0;
    let totalQ = 0;
    let rightQ = 0;
    LESSONS.forEach((L) => {
      const qs = lessonQuizStats(L);
      totalQ += qs.answered;
      rightQ += qs.correct;
    });
    const noteKeys = Object.keys(state.notes || {}).filter((k) => lessonBySlug[k] && (state.notes[k] || "").trim());
    const lastL = state.lastRead && lessonBySlug[state.lastRead.slug] ? lessonBySlug[state.lastRead.slug] : null;

    const previewHTML = pendingImport
      ? `<div class="backup-preview">
           <strong>${bn ? "ব্যাকআপ ফাইল যাচাই সফল:" : "Backup validated and ready:"}</strong><br/>
           ${pendingImport.completed.length} ${bn ? "সম্পন্ন অধ্যায়" : "completed"} ·
           ${pendingImport.bookmarks.length} ${bn ? "বুকমার্ক" : "bookmarks"} ·
           ${Object.keys(pendingImport.notes).length} ${bn ? "নোট" : "notes"} ·
           ${Object.keys(pendingImport.quizAnswers).length} ${bn ? "কুইজ উত্তর" : "quiz answers"}
           <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
             <button type="button" class="btn btn-sm btn-primary" id="impMergeBtn">${bn ? "বর্তমানের সাথে যুক্ত করুন (Merge)" : "Merge with Current"}</button>
             <button type="button" class="btn btn-sm btn-danger" id="impReplaceBtn">${bn ? "পুরো প্রতিস্থাপন (Replace)" : "Replace Everything"}</button>
             <button type="button" class="btn btn-sm btn-ghost" id="impCancelBtn">${bn ? "বাতিল" : "Cancel"}</button>
           </div>
         </div>`
      : "";

    $("#app").innerHTML = `
      <div class="wrap desk-wrap">
        <span class="sec-kicker">${bn ? "ব্যক্তিগত পাঠ ও ব্যাকআপ" : "Browser Save & Portable Backup"}</span>
        <h1 style="font-size:clamp(25px,3.4vw,38px);margin:4px 0 8px;">${bn ? "আমার পড়ার ডেস্ক ও JSON ব্যাকআপ" : "My Study Desk & JSON Backup"}</h1>
        <p class="sec-sub">${bn
          ? "কোনো লগইন ছাড়াই আপনার পড়া, শেষ অবস্থান, কুইজ ফলাফল, বুকমার্ক ও নোট এই ব্রাউজারে সংরক্ষিত থাকে। অন্য ডিভাইসে নিতে JSON ফাইল এক্সপোর্ট বা ইমপোর্ট করুন।"
          : "All reading progress, last scroll position, quiz scores, bookmarks, notes, and your custom syllabus preset stay privately in this browser, export or import a portable JSON file anytime to move across devices."}</p>

        <div class="desk-stats desk-stats-clean">
          <div class="desk-stat"><strong>${doneCount}/${LESSONS.length}</strong><span>${bn ? "সম্পন্ন অধ্যায়" : "Completed"}</span></div>
          <div class="desk-stat"><strong>${avgPct}%</strong><span>${bn ? "গড় অগ্রগতি" : "Avg. Progress"}</span></div>
          <div class="desk-stat"><strong>${totalQ ? `${rightQ}/${totalQ}` : "0/0"}</strong><span>${bn ? "কুইজ স্কোর" : "Quiz Score"}</span></div>
          <div class="desk-stat"><strong>${state.bookmarks.length} · ${noteKeys.length}</strong><span>${bn ? "বুকমার্ক · নোট" : "Saved · Notes"}</span></div>
        </div>

        <div class="desk-grid">
          <div>
            ${
              lastL
                ? `<section class="desk-card">
                     <h3>${bn ? "যেখান থেকে থেমেছিলেন" : "Pick Up Where You Left Off"}</h3>
                     <p class="lead-sm">${bn ? "অধ্যায়" : "Module"} ${lastL.num}: <strong>${esc(t(lastL.title))}</strong> · ${clampPct(state.lastRead.scrollPct)}% ${bn ? "পড়া হয়েছে" : "read"} (${formatRelDate(state.lastRead.ts, bn)})</p>
                     <div style="display:flex;gap:8px;flex-wrap:wrap;">
                       <button type="button" class="btn btn-sm btn-primary" id="deskResumeBtn">${bn ? "পড়া চালিয়ে যান →" : "Resume Reading →"}</button>
                       <a class="btn btn-sm btn-ghost" href="${p}index.html#/syllabus">${bn ? "PDF পাঠ্যক্রম তৈরি" : "Build PDF Syllabus"}</a>
                     </div>
                   </section>`
                : ""
            }

            <section class="desk-card">
              <h3>${bn ? "অধ্যায়ভিত্তিক অগ্রগতি" : "Chapter Progress"}</h3>
              <div class="desk-list">
                ${LESSONS.map((L) => {
                  const done = state.completed.includes(L.slug);
                  const prog = done ? 100 : state.progress[L.slug] ? clampPct(state.progress[L.slug].scrollPct) : 0;
                  const qs = lessonQuizStats(L);
                  return `<div class="desk-row desk-row-clean">
                    <div class="desk-row-main">
                      <strong>${state.bookmarks.includes(L.slug) ? "★ " : ""}${L.num}. ${esc(t(L.title))}</strong>
                      <div class="desk-mini-bar"><span style="width:${prog}%"></span></div>
                      <small>${prog}% ${bn ? "পড়া" : "read"}${qs.answered ? ` · ${bn ? "কুইজ" : "Quiz"} ${qs.correct}/${qs.total}` : ""}${done ? (bn ? " · সম্পন্ন" : " · Done") : ""}</small>
                    </div>
                    <button type="button" class="btn btn-sm ${done ? "btn-ghost" : "btn-primary"}" data-jump="${L.slug}" data-pct="${done ? 0 : prog}">${done ? (bn ? "পুনর্পাঠ" : "Review") : prog > 5 ? (bn ? "চালান" : "Resume") : (bn ? "পড়ুন" : "Start")}</button>
                  </div>`;
                }).join("")}
              </div>
            </section>

            <section class="desk-card">
              <h3>${bn ? "আমার সংরক্ষিত নোট" : "Saved Study Notes"} (${noteKeys.length})</h3>
              ${
                noteKeys.length
                  ? `<div class="desk-list">${noteKeys
                      .map((slug) => {
                        const L = lessonBySlug[slug];
                        return `<div class="desk-row" style="align-items:flex-start;">
                          <div class="desk-row-main">
                            <strong>${L.num}. ${esc(t(L.title))}</strong>
                            <div class="desk-note-snip">${esc(state.notes[slug])}</div>
                          </div>
                          <div style="display:flex;gap:5px;">
                            <a class="btn btn-sm btn-ghost" href="${p}index.html#/lesson/${slug}">${bn ? "দেখুন" : "Open"}</a>
                            <button type="button" class="btn btn-sm btn-danger" data-delnote="${slug}" aria-label="Delete note">×</button>
                          </div>
                        </div>`;
                      })
                      .join("")}</div>`
                  : `<p class="lead-sm">${bn ? "এখনো কোনো নোট লেখা হয়নি। যেকোনো অধ্যায়ের ভেতর ‘আমার ব্যক্তিগত নোট’ খুলে লিখে রাখুন।" : "No notes yet. Open any chapter and expand 'My Personal Study Notes' to jot reflections that stay saved here."}</p>`
              }
            </section>
          </div>

          <div>
            <section class="desk-card">
              <h3>${bn ? "JSON ব্যাকআপ (এক্সপোর্ট ও ইমপোর্ট)" : "JSON Backup (Export & Import)"}</h3>
              <p class="lead-sm">${bn
                ? `সর্বশেষ ব্রাউজার সেভ: ${formatRelDate(state.updatedAt, true)}। এই ফাইলটি সম্পূর্ণ অফলাইন, মানুষের পাঠযোগ্য ও যেকোনো ব্রাউজারে ইমপোর্টযোগ্য।`
                : `Last browser save: ${formatRelDate(state.updatedAt, false)}. Backups are plain, portable JSON files you can store on Drive, GitHub, or another device.`}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm btn-primary" id="exportJsonBtn">${bn ? "JSON এক্সপোর্ট করুন" : "Export JSON Backup"}</button>
                <label class="btn btn-sm btn-ghost" style="cursor:pointer;">
                  ${bn ? "JSON ইমপোর্ট করুন" : "Import JSON Backup"}
                  <input id="importJsonInput" type="file" accept=".json,application/json" style="display:none;" />
                </label>
              </div>
              <div class="backup-box">
                <strong>${bn ? "ব্যাকআপে যা থাকছে:" : "Included in backup:"}</strong>
                ${bn
                  ? "ভাষা, পাঠের স্তর, থিম, সম্পন্ন অধ্যায়, শেষ অবস্থান, স্ক্রল শতাংশ, কুইজ উত্তর, বুকমার্ক, ব্যক্তিগত নোট এবং কাস্টম PDF পাঠ্যক্রম প্রিসেট।"
                  : "Language, reading mode, theme, completed chapters, last position & scroll %, quiz answers, bookmarks, personal notes, and custom PDF syllabus preset."}
              </div>
              ${importError ? `<div class="backup-err">${esc(importError)}</div>` : ""}
              ${previewHTML}

              <details class="desk-danger-details" ${clearConfirm ? "open" : ""}>
                <summary>${bn ? "রিসেট অপশন (সতর্কতা)" : "Reset options (Caution)"}</summary>
                <div class="danger-row" style="margin-top:10px;">
                  ${
                    clearConfirm
                      ? `<span style="font-size:12.4px;color:var(--terra);font-weight:700;">${bn ? "সব স্থানীয় তথ্য মুছে ফেলবেন?" : "Erase all saved browser data?"}</span>
                         <button type="button" class="btn btn-sm btn-danger" id="confirmClearBtn">${bn ? "হ্যাঁ, মুছুন" : "Confirm Erase"}</button>
                         <button type="button" class="btn btn-sm btn-ghost" id="cancelClearBtn">${bn ? "বাতিল" : "Cancel"}</button>`
                      : `<button type="button" class="btn btn-sm btn-danger" id="clearStoreBtn">${bn ? "সব অগ্রগতি মুছুন" : "Clear Local Data"}</button>`
                  }
                </div>
              </details>
            </section>

            <section class="desk-card">
              <h3>${bn ? "বুকমার্ক তালিকা" : "Bookmarked Chapters"} (${state.bookmarks.length})</h3>
              ${
                state.bookmarks.length
                  ? `<div class="desk-list">${state.bookmarks
                      .filter((s) => lessonBySlug[s])
                      .map(
                        (s) => `<div class="desk-row">
                          <div class="desk-row-main"><strong>★ ${lessonBySlug[s].num}. ${esc(t(lessonBySlug[s].title))}</strong></div>
                          <div style="display:flex;gap:5px;">
                            <a class="btn btn-sm btn-ghost" href="${p}index.html#/lesson/${s}">${bn ? "পড়ুন" : "Read"}</a>
                            <button type="button" class="btn btn-sm btn-ghost" data-unbm="${s}" aria-label="Remove bookmark">×</button>
                          </div>
                        </div>`
                      )
                      .join("")}</div>`
                  : `<p class="lead-sm">${bn ? "কোনো বুকমার্ক নেই। অধ্যায়ের উপরের '☆ বুকমার্ক' বোতামে ক্লিক করে সংরক্ষণ করুন।" : "No bookmarks yet. Tap '☆ Bookmark' at the top of any chapter to save it here."}</p>`
              }
            </section>
          </div>
        </div>
        ${window.FBC_EXT && window.FBC_EXT.renderExploreStrip ? window.FBC_EXT.renderExploreStrip(state, esc, p) : ""}
      </div>`;

    const rBtn = $("#deskResumeBtn");
    if (rBtn && lastL) {
      rBtn.addEventListener("click", () => {
        pendingResume = { slug: lastL.slug, scrollPct: clampPct(state.lastRead.scrollPct) };
        location.hash = `#/lesson/${lastL.slug}`;
      });
    }
    app.querySelectorAll("[data-jump]").forEach((b) =>
      b.addEventListener("click", () => {
        const slug = b.dataset.jump;
        const pct = Number(b.dataset.pct) || 0;
        if (pct > 5) pendingResume = { slug, scrollPct: pct };
        location.hash = `#/lesson/${slug}`;
      })
    );
    app.querySelectorAll("[data-delnote]").forEach((b) =>
      b.addEventListener("click", () => {
        delete state.notes[b.dataset.delnote];
        saveStore();
        renderTopbar(p);
        renderProgress(p);
      })
    );
    app.querySelectorAll("[data-unbm]").forEach((b) =>
      b.addEventListener("click", () => {
        state.bookmarks = state.bookmarks.filter((x) => x !== b.dataset.unbm);
        saveStore();
        renderTopbar(p);
        renderProgress(p);
      })
    );

    $("#exportJsonBtn").addEventListener("click", () => {
      const payload = Object.assign({}, state, {
        schema: BACKUP_SCHEMA,
        version: 2,
        exportedAt: new Date().toISOString(),
      });
      downloadFile(`free-bengal-chronicle-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json");
      showToast(bn ? "JSON ব্যাকআপ ডাউনলোড হয়েছে" : "JSON backup exported");
    });

    $("#importJsonInput").addEventListener("change", (e) => {
      importError = "";
      pendingImport = null;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > MAX_BACKUP_BYTES) {
        importError = bn ? "ফাইলটি ২ MB-এর বড়।" : "File is too large (max 2 MB).";
        renderProgress(p);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          pendingImport = sanitizeBackup(JSON.parse(String(reader.result || "")));
        } catch (err) {
          importError = `${bn ? "JSON যাচাই ব্যর্থ:" : "Invalid backup JSON:"} ${err.message}`;
        }
        renderProgress(p);
      };
      reader.onerror = () => {
        importError = bn ? "ফাইল পড়া যায়নি।" : "Could not read file.";
        renderProgress(p);
      };
      reader.readAsText(file);
    });

    const impMerge = $("#impMergeBtn");
    if (impMerge) {
      impMerge.addEventListener("click", () => {
        const merged = mergeBackups(state, pendingImport);
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, merged);
        pendingImport = null;
        saveStore();
        showToast(bn ? "ব্যাকআপ যুক্ত করা হয়েছে" : "Backup merged successfully");
        rerender({ force: true });
      });
    }
    const impReplace = $("#impReplaceBtn");
    if (impReplace) {
      impReplace.addEventListener("click", () => {
        const fresh = sanitizeBackup(pendingImport);
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh);
        pendingImport = null;
        saveStore();
        showToast(bn ? "ব্যাকআপ দিয়ে প্রতিস্থাপিত হয়েছে" : "Backup restored");
        rerender({ force: true });
      });
    }
    const impCancel = $("#impCancelBtn");
    if (impCancel) {
      impCancel.addEventListener("click", () => {
        pendingImport = null;
        renderProgress(p);
      });
    }

    const clr = $("#clearStoreBtn");
    if (clr) {
      clr.addEventListener("click", () => {
        clearConfirm = true;
        renderProgress(p);
      });
    }
    const cxl = $("#cancelClearBtn");
    if (cxl) {
      cxl.addEventListener("click", () => {
        clearConfirm = false;
        renderProgress(p);
      });
    }
    const cfm = $("#confirmClearBtn");
    if (cfm) {
      cfm.addEventListener("click", () => {
        const fresh = defaultState();
        fresh.onboarded = true;
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh);
        clearConfirm = false;
        pendingImport = null;
        try {
          localStorage.removeItem(STORE_KEY);
          localStorage.removeItem(LEGACY_STORE_KEY);
        } catch {}
        saveStore();
        showToast(bn ? "স্থানীয় তথ্য মুছে ফেলা হয়েছে" : "Browser data cleared");
        rerender({ force: true });
      });
    }
  }

  /* ---------- REFERENCE LIBRARY PAGE ---------- */
  const refState = { tab: "library", q: "", cat: "all", freeOnly: true };

  function renderReference() {
    currentView = "reference";
    activeLessonSlug = null;
    const app = $("#app");
    const bn = state.lang === "bn";
    if (typeof RESOURCES === "undefined") {
      app.innerHTML = `<div class="wrap" style="padding:40px 22px;">Archive data not loaded.</div>`;
      return;
    }
    const counts = getArchiveCounts();

    app.innerHTML = `
      <div class="wrap" style="padding:32px 26px 60px;">
        <span class="sec-kicker">${bn ? "সহায়ক গবেষণা গ্রন্থাগার" : "Companion Research Library"}</span>
        <h1 style="font-size:clamp(26px,3.6vw,40px);margin:4px 0 10px;">
          ${bn ? "মানচিত্র, উৎস, ডিএনএ ও সুফি-ইতিহাসবিদদের সংগ্রহ" : "Maps, Sources, DNA & Primary Voices"}
        </h1>
        <p class="sec-sub">
          ${bn
            ? `${counts.free}টি মুক্ত উৎস (মোট ${counts.total}টি) · ${counts.maps}টি ঐতিহাসিক মানচিত্র · ${counts.voicesDir} জন ইতিহাসবিদ, দার্শনিক ও সুফি সাধক।`
            : `${counts.free} open-access sources (of ${counts.total} total) · ${counts.maps} historical maps · ${counts.voicesDir} Muslim historians, philosophers & Sufi saints.`}
        </p>
        <div class="ref-tabs" role="tablist" aria-label="${bn ? "গ্রন্থাগার বিভাগ" : "Library sections"}">
          <button type="button" role="tab" aria-selected="${refState.tab === "library"}" class="ref-tab ${refState.tab === "library" ? "active" : ""}" data-rtab="library">${bn ? "গ্রন্থাগার" : "Library"} (${counts.free}/${counts.total})</button>
          <button type="button" role="tab" aria-selected="${refState.tab === "maps"}" class="ref-tab ${refState.tab === "maps" ? "active" : ""}" data-rtab="maps">${bn ? "মানচিত্র" : "Maps"} (${counts.maps})</button>
          <button type="button" role="tab" aria-selected="${refState.tab === "voices"}" class="ref-tab ${refState.tab === "voices" ? "active" : ""}" data-rtab="voices">${bn ? "ইতিহাসবিদ ও সুফি" : "Historians & Sufis"} (${counts.voicesDir})</button>
          <button type="button" role="tab" aria-selected="${refState.tab === "dna"}" class="ref-tab ${refState.tab === "dna" ? "active" : ""}" data-rtab="dna">${bn ? "ডিএনএ, অর্থনীতি ও জীবন" : "DNA, Economy & Life"}</button>
        </div>
        <div id="refBody"></div>
      </div>`;

    app.querySelectorAll("[data-rtab]").forEach((b) =>
      b.addEventListener("click", () => {
        refState.tab = b.dataset.rtab;
        if (history.replaceState) history.replaceState(null, "", `#${refState.tab}`);
        renderReference();
      })
    );
    renderRefBody();
  }

  const REF_CATS_BN = {
    dossiers: "গবেষণা ডসিয়ার ও মাইন্ডম্যাপ",
    ref: "বিশ্বকোষ ও রেফারেন্স",
    survey: "সর্বজনীন ইতিহাস গ্রন্থ",
    ancient: "প্রাচীন ও মধ্যযুগীয় বাংলা",
    epigraphy: "শিলালিপি, মুদ্রা ও তাম্রশাসন",
    genomics: "জিনোমিক্স ও বাঙালির ডিএনএ",
    islamic: "মুসলিম ইতিহাসবিদ ও চিন্তাবিদ",
    sufism: "সুফি সাধক ও মরমী ধারা",
    colonial: "ঔপনিবেশিক বাংলা ও ব্রিটিশ আমল",
    partition: "দেশভাগ ১৯৪৭ ও পাকিস্তান আমল",
    liberation: "মুক্তিযুদ্ধ ১৯৭১",
    language: "ভাষা আন্দোলন ১৯৫২",
    social: "সমাজ, অর্থনীতি ও সংস্কৃতি",
    art: "শিল্পকলা, স্থাপত্য ও প্রত্নতত্ত্ব",
    primary: "প্রাথমিক উৎস ও বিবরণী",
    archives: "আর্কাইভ ও ডিজিটাল গ্রন্থাগার",
    journals: "জার্নাল ও গবেষণা প্রতিষ্ঠান",
    museums: "জাদুঘর ও ঐতিহাসিক স্থান",
    lectures: "বক্তৃতা ও অনলাইন কোর্স",
    media: "তথ্যচিত্র, চলচ্চিত্র ও পডকাস্ট",
    maps: "মানচিত্র, গেজেটিয়ার ও আদমশুমারি"
  };
  const REF_TYPES_BN = {
    book: "গ্রন্থ",
    series: "গ্রন্থমালা",
    encyclopedia: "বিশ্বকোষ",
    article: "প্রবন্ধ",
    paper: "গবেষণাপত্র",
    archive: "আর্কাইভ",
    database: "ডেটাবেস",
    journal: "জার্নাল",
    course: "অনলাইন কোর্স",
    lecture: "বক্তৃতামালা",
    doc: "তথ্যচিত্র",
    podcast: "পডকাস্ট",
    museum: "জাদুঘর",
    website: "ওয়েব পোর্টাল",
    primary: "প্রাথমিক উৎস",
    chronicle: "মধ্যযুগীয় বিবরণী",
    inscription: "শিলালিপি / সনদ",
    map: "মানচিত্র / গেজেটিয়ার",
    thesis: "থিসিস ভান্ডার",
    dossier: "গবেষণা ডসিয়ার",
    mindmap: "মাইন্ডম্যাপ",
    philosopher: "দর্শন ও চিন্তা",
    sufi: "সুফি সাধক / মাজার"
  };

  function refPagerHTML(page, totalPages, bn, prefixAttr) {
    if (totalPages <= 1) return "";
    const nums = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) nums.push(i);
      else if (nums[nums.length - 1] !== "...") nums.push("...");
    }
    return `<div class="pager" role="navigation" aria-label="${bn ? "পৃষ্ঠা পরিবর্তন" : "Pagination"}">
      <button type="button" class="pager-btn" ${prefixAttr}="${page - 1}" ${page <= 1 ? "disabled" : ""}>${bn ? "← পূর্ববর্তী" : "← Prev"}</button>
      <div class="pager-nums">
        ${nums.map((n) => n === "..." ? `<span class="pager-gap">...</span>` : `<button type="button" class="pager-num ${n === page ? "active" : ""}" ${prefixAttr}="${n}" ${n === page ? 'aria-current="page"' : ""}>${n}</button>`).join("")}
      </div>
      <button type="button" class="pager-btn" ${prefixAttr}="${page + 1}" ${page >= totalPages ? "disabled" : ""}>${bn ? "পরবর্তী →" : "Next →"}</button>
    </div>`;
  }

  function renderRefBody() {
    const body = $("#refBody");
    const bn = state.lang === "bn";
    if (!body) return;

    if (!refState.page) refState.page = 1;
    if (!refState.mapPage) refState.mapPage = 1;
    if (!refState.voicePage) refState.voicePage = 1;
    if (!refState.voiceCat) refState.voiceCat = "all";

    const exploreHTML = window.FBC_EXT && window.FBC_EXT.renderExploreStrip
      ? window.FBC_EXT.renderExploreStrip(state, esc, "./")
      : "";

    if (refState.tab === "maps") {
      const PER = 6;
      const totalPages = Math.max(1, Math.ceil(HISTORICAL_MAPS.length / PER));
      if (refState.mapPage > totalPages) refState.mapPage = totalPages;
      const start = (refState.mapPage - 1) * PER;
      const slice = HISTORICAL_MAPS.slice(start, start + PER);
      body.innerHTML = `
        <div class="pager-meta-row">
          <p class="lib-count" style="margin:0;">${bn ? `${HISTORICAL_MAPS.length}টি মানচিত্রের মধ্যে ${start + 1} থেকে ${Math.min(start + PER, HISTORICAL_MAPS.length)} (পৃষ্ঠা ${refState.mapPage}/${totalPages})` : `Showing ${start + 1} to ${Math.min(start + PER, HISTORICAL_MAPS.length)} of ${HISTORICAL_MAPS.length} historical plates (Page ${refState.mapPage} of ${totalPages})`}</p>
          ${refPagerHTML(refState.mapPage, totalPages, bn, "data-mpg")}
        </div>
        <div class="map-grid">${slice.map(
          (m) => `
          <article class="map-card">
            <div class="map-card-frame">
              <img src="./${esc(m.file)}" alt="${esc(m.title)}" loading="lazy" />
            </div>
            <div class="mc-body">
              <div class="mod-period">${bn ? "প্লেট" : "Plate"} ${esc(m.num)} · ${esc(m.year)}</div>
              <h4>${esc(m.title)}</h4>
              <p>${esc(m.shows)}</p>
              <div style="margin-top:8px;font-size:12px;"><a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener">${bn ? "মূল উৎস ↗" : "Source ↗"}</a></div>
            </div>
          </article>`
        ).join("")}</div>
        <div style="margin-top:18px;">${refPagerHTML(refState.mapPage, totalPages, bn, "data-mpg")}</div>
        ${exploreHTML}`;
      body.querySelectorAll("[data-mpg]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const next = Number(btn.dataset.mpg);
          if (next < 1 || next > totalPages) return;
          refState.mapPage = next;
          renderRefBody();
          body.scrollIntoView({ behavior: "smooth", block: "start" });
        })
      );
      return;
    }

    if (refState.tab === "voices") {
      const combined = [
        ...MUSLIM_HISTORIANS.map((x) => ({ ...x, _group: "hist", _glbl: bn ? "ইতিহাসবিদ ও ভূগোলবিদ" : "Historian / Geographer" })),
        ...MUSLIM_PHILOSOPHERS.map((x) => ({ ...x, _group: "phil", _glbl: bn ? "দার্শনিক ও চিন্তাবিদ" : "Philosopher / Thinker" })),
        ...SUFI_SAINTS.map((x) => ({ ...x, _group: "sufi", _glbl: bn ? "সুফি সাধক ও মরমী" : "Sufi Saint / Mystic" }))
      ];
      const filtered = refState.voiceCat === "all" ? combined : combined.filter((x) => x._group === refState.voiceCat);
      const PER = 12;
      const totalPages = Math.max(1, Math.ceil(filtered.length / PER));
      if (refState.voicePage > totalPages) refState.voicePage = totalPages;
      const start = (refState.voicePage - 1) * PER;
      const slice = filtered.slice(start, start + PER);

      body.innerHTML = `
        <div class="theme-pills" style="margin-bottom:14px;">
          <button type="button" class="pill ${refState.voiceCat === "all" ? "active" : ""}" data-vcat="all">${bn ? `সব (${combined.length})` : `All (${combined.length})`}</button>
          <button type="button" class="pill ${refState.voiceCat === "hist" ? "active" : ""}" data-vcat="hist">${bn ? `ইতিহাসবিদ (${MUSLIM_HISTORIANS.length})` : `Historians (${MUSLIM_HISTORIANS.length})`}</button>
          <button type="button" class="pill ${refState.voiceCat === "phil" ? "active" : ""}" data-vcat="phil">${bn ? `দার্শনিক (${MUSLIM_PHILOSOPHERS.length})` : `Philosophers (${MUSLIM_PHILOSOPHERS.length})`}</button>
          <button type="button" class="pill ${refState.voiceCat === "sufi" ? "active" : ""}" data-vcat="sufi">${bn ? `সুফি সাধক (${SUFI_SAINTS.length})` : `Sufi Saints (${SUFI_SAINTS.length})`}</button>
        </div>
        <div class="pager-meta-row">
          <p class="lib-count" style="margin:0;">${bn ? `${filtered.length} জন মনীষীর মধ্যে ${start + 1} থেকে ${Math.min(start + PER, filtered.length)} (পৃষ্ঠা ${refState.voicePage}/${totalPages})` : `Showing ${start + 1} to ${Math.min(start + PER, filtered.length)} of ${filtered.length} profiles (Page ${refState.voicePage} of ${totalPages})`}</p>
          ${refPagerHTML(refState.voicePage, totalPages, bn, "data-vpg")}
        </div>
        <div class="res-grid">${slice
          .map(
            (x) => `
          <article class="res-card">
            <div class="res-meta">${esc(x._glbl)} · ${esc(x.years || x.period || "")}</div>
            <h4>${esc(x.name)}</h4>
            ${bn ? `<div class="res-bn-note">${esc(x.era || x.stream || x.place || "")}</div>` : ""}
            <p>${esc(x.said || x.summary || "")}</p>
            <div class="res-foot"><span class="res-author">${esc(x.work || x.tariqa || "")}</span><a href="${esc(x.url)}" target="_blank" rel="noopener">${bn ? "সূত্র খুলুন ↗" : "Open ↗"}</a></div>
          </article>`
          )
          .join("")}</div>
        <div style="margin-top:18px;">${refPagerHTML(refState.voicePage, totalPages, bn, "data-vpg")}</div>
        ${exploreHTML}`;

      body.querySelectorAll("[data-vcat]").forEach((btn) =>
        btn.addEventListener("click", () => { refState.voiceCat = btn.dataset.vcat; refState.voicePage = 1; renderRefBody(); })
      );
      body.querySelectorAll("[data-vpg]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const next = Number(btn.dataset.vpg);
          if (next < 1 || next > totalPages) return;
          refState.voicePage = next;
          renderRefBody();
          body.scrollIntoView({ behavior: "smooth", block: "start" });
        })
      );
      return;
    }

    if (refState.tab === "dna") {
      body.innerHTML = `
        <div class="daily-box" style="margin-top:0;"><h3>${bn ? "বাঙালির ডিএনএ সারসংক্ষেপ" : "Bengali DNA Summary"}</h3><p>${esc(BENGALI_DNA.summary)}</p></div>
        <div class="scholar-note" style="margin-bottom:20px;"><strong>${bn ? "বৈজ্ঞানিক সতর্কতা" : "Scientific Caveats"}</strong>${esc(BENGALI_DNA.caveats)}</div>
        <h3>${bn ? "অর্থনৈতিক ইতিহাস (১৫০০ খ্রি.পূ. থেকে ২০২৬)" : "Economic History (1500 BCE to Dec 2026)"}</h3>
        <div class="res-grid" style="margin-bottom:24px;">${BENGAL_ECONOMY.map(
          (e) => `<article class="res-card"><div class="res-meta">${esc(e.era)}</div><h4>${esc(e.title)}</h4><p>${esc(e.highlights)}</p><div class="res-foot"><span></span><a href="${esc(e.url)}" target="_blank" rel="noopener">${bn ? "সূত্র ↗" : "Source ↗"}</a></div></article>`
        ).join("")}</div>
        <h3>${bn ? "দৈনন্দিন জীবন" : "Daily Life & Material Culture"}</h3>
        <div class="res-grid">${BENGAL_DAILY_LIFE.map(
          (l) => `<article class="res-card"><div class="res-meta">${esc(l.era)}</div><h4>${esc(l.topic)}</h4><p>${esc(l.detail)}</p><div class="res-foot"><span></span><a href="${esc(l.url)}" target="_blank" rel="noopener">${bn ? "সূত্র ↗" : "Source ↗"}</a></div></article>`
        ).join("")}</div>
        ${exploreHTML}`;
      return;
    }

    body.innerHTML = `
      ${bn ? `<div class="bn-archive-note">নোট: আন্তর্জাতিক গ্রন্থ ও আর্কাইভের মূল শিরোনাম ও লেখকের নাম সঠিক উদ্ধৃতির জন্য ইংরেজিতে রাখা হয়েছে; প্রতিটি কার্ডের বিভাগ, ধরন ও নির্দেশনা বাংলায় যুক্ত করা হলো।</div>` : ""}
      <div class="filter-bar">
        <input id="libSearch" type="search" aria-label="${bn ? "উৎস অনুসন্ধান" : "Search resources"}" value="${esc(refState.q)}" placeholder="${bn ? "শিরোনাম, লেখক বা বিষয় লিখুন..." : "Search title, author, or topic..."}" />
        <select id="libCat" aria-label="${bn ? "বিভাগ বাছাই" : "Filter by category"}">
          <option value="all">${bn ? "সকল বিভাগ" : "All categories"}</option>
          ${CATS.map((c) => `<option value="${c.id}" ${refState.cat === c.id ? "selected" : ""}>${esc(bn ? (REF_CATS_BN[c.id] || c.name) : c.name)}</option>`).join("")}
        </select>
        <label style="font-size:13px;display:flex;gap:6px;align-items:center;cursor:pointer;">
          <input id="libFree" type="checkbox" ${refState.freeOnly ? "checked" : ""} />
          ${bn ? "শুধু মুক্ত উৎস" : "Open Access only"}
        </label>
      </div>
      <div class="pager-meta-row">
        <div id="libCount" class="lib-count" aria-live="polite" style="margin:0;"></div>
        <div id="libTopPager"></div>
      </div>
      <div id="libResults" class="res-grid"></div>
      <div id="libBottomPager" style="margin-top:18px;"></div>
      ${exploreHTML}`;

    const PER = 12;
    const paint = () => {
      const q = refState.q.toLowerCase().trim();
      const rows = RESOURCES.filter((r) => {
        if (refState.freeOnly && !r.free) return false;
        if (refState.cat !== "all" && r.c !== refState.cat) return false;
        if (!q) return true;
        return `${r.t} ${r.a} ${r.d} ${REF_CATS_BN[r.c] || ""} ${(r.g || []).join(" ")}`.toLowerCase().includes(q);
      });
      const totalPages = Math.max(1, Math.ceil(rows.length / PER));
      if (refState.page > totalPages) refState.page = totalPages;
      const start = (refState.page - 1) * PER;
      const slice = rows.slice(start, start + PER);

      $("#libCount").textContent = rows.length
        ? (bn
            ? `মোট ${rows.length}টি উৎসের মধ্যে ${start + 1} থেকে ${Math.min(start + PER, rows.length)} দেখানো হচ্ছে (পৃষ্ঠা ${refState.page}/${totalPages})`
            : `Showing ${start + 1} to ${Math.min(start + PER, rows.length)} of ${rows.length} resources (Page ${refState.page} of ${totalPages})`)
        : (bn ? "কোনো উৎস পাওয়া যায়নি।" : "No matching resources.");

      const pgHTML = refPagerHTML(refState.page, totalPages, bn, "data-lpg");
      $("#libTopPager").innerHTML = pgHTML;
      $("#libBottomPager").innerHTML = pgHTML;

      $("#libResults").innerHTML = slice.length
        ? slice
            .map((r) => {
              const typeLabel = bn ? (REF_TYPES_BN[r.k] || TYPES[r.k] || r.k) : (TYPES[r.k] || r.k);
              const catLabel = bn ? (REF_CATS_BN[r.c] || r.c) : ((CATS.find((x) => x.id === r.c) || {}).name || r.c);
              const bnDesc = `${catLabel} বিভাগের একটি ${r.free ? "উন্মুক্ত" : "নির্বাচিত"} ${typeLabel} উৎস${r.y ? ` (${r.y})` : ""}। মূল শিরোনাম ও উৎস-তথ্য সঠিক উদ্ধৃতির জন্য ইংরেজিতে রাখা হয়েছে।`;
              return `<article class="res-card">
                <div class="res-meta">${esc(typeLabel)}${r.y ? ` · ${esc(r.y)}` : ""}${r.free ? (bn ? " · উন্মুক্ত উৎস" : " · Open Access") : (bn ? " · সীমিত প্রবেশাধিকার" : "")}</div>
                <h4>${esc(r.t)}</h4>
                ${r.a ? `<div class="res-author">${bn ? "লেখক/সংগ্রাহক:" : "By:"} ${esc(r.a)}</div>` : ""}
                ${bn ? `<p class="res-bn-desc">${esc(bnDesc)}</p><details class="res-en-more"><summary>মূল ইংরেজি বিবরণ (EN)</summary><p>${esc(r.d)}</p></details>` : `<p>${esc(r.d)}</p>`}
                <div class="res-foot"><span>${r.fromDocs ? (bn ? "গবেষণা ডসিয়ার" : "Dossier") : (bn ? esc(catLabel) : "")}</span><a href="${esc(r.u)}" target="_blank" rel="noopener">${bn ? "উৎস খুলুন ↗" : "Open ↗"}</a></div>
              </article>`;
            })
            .join("")
        : `<p style="color:var(--muted);">${bn ? "কোনো মিল পাওয়া যায়নি।" : "No matches found."}</p>`;

      body.querySelectorAll("[data-lpg]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const next = Number(btn.dataset.lpg);
          if (next < 1 || next > totalPages) return;
          refState.page = next;
          paint();
          $("#libCount").scrollIntoView({ behavior: "smooth", block: "start" });
        })
      );
    };
    $("#libSearch").addEventListener("input", (e) => { refState.q = e.target.value; refState.page = 1; paint(); });
    $("#libCat").addEventListener("change", (e) => { refState.cat = e.target.value; refState.page = 1; paint(); });
    $("#libFree").addEventListener("change", (e) => { refState.freeOnly = e.target.checked; refState.page = 1; paint(); });
    paint();
  }

  /* ---------- SCROLL AUTO-SAVE & ROUTER ---------- */
  window.addEventListener("scroll", () => {
    if (!currentView.startsWith("lesson:") || !activeLessonSlug) return;
    if (scrollSaveTimer) clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      const docH = document.documentElement ? document.documentElement.scrollHeight : 0;
      const winH = window.innerHeight || 0;
      const maxScroll = Math.max(1, docH - winH);
      const y = window.scrollY || 0;
      const pct = clampPct((y / maxScroll) * 100);
      const slug = activeLessonSlug;
      const prev = state.progress[slug];
      state.progress[slug] = {
        scrollPct: prev ? Math.max(prev.scrollPct, pct) : pct,
        visits: prev ? prev.visits : 1,
        lastTs: new Date().toISOString(),
      };
      state.lastRead = { slug, mode: state.mode, scrollPct: pct, ts: state.progress[slug].lastTs };
      saveStore();
    }, 350);
  });

  function rerender(opts) {
    const force = opts && opts.force;
    applyAttrs();
    const pageType = document.body.dataset.page || "home";
    const prefix = document.body.dataset.prefix || "./";
    renderMasthead(prefix);
    renderTopbar(prefix);
    renderFooter(prefix);

    if (pageType === "reference") {
      const h = location.hash.replace(/^#/, "");
      if (REF_TABS.includes(h)) refState.tab = h;
      renderReference();
      return;
    }
    if (pageType === "syllabus") {
      renderSyllabus(prefix);
      return;
    }
    if (pageType === "progress") {
      renderProgress(prefix);
      return;
    }
    if (pageType === "inquiries" && window.FBC_INQ) {
      window.FBC_INQ.renderInquiries($("#app"), { prefix, state });
      return;
    }
    if (["sources", "themes", "atlas", "people", "glossary", "timeline"].includes(pageType) && window.FBC_EXT) {
      window.FBC_EXT.renderView(pageType, { prefix, state, t, esc, showToast });
      return;
    }
    if (pageType === "lesson" && window.INITIAL_LESSON) {
      renderLesson(window.INITIAL_LESSON, prefix);
      return;
    }

    const h = location.hash;
    if (h === "#/inquiries" && window.FBC_INQ) {
      window.FBC_INQ.renderInquiries($("#app"), { prefix, state });
      currentView = "inquiries";
      if (!force) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const extMatch = h.match(/^#\/(sources|themes|atlas|people|glossary|timeline)(?:\/([a-z0-9-]+))?$/i);
    if (extMatch && window.FBC_EXT) {
      window.FBC_EXT.renderView(extMatch[1].toLowerCase(), { prefix, state, t, esc, showToast, sub: extMatch[2] || "" });
      currentView = extMatch[1].toLowerCase();
      if (!force) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (h === "#/syllabus") {
      renderSyllabus(prefix);
      if (!force) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (h === "#/progress") {
      renderProgress(prefix);
      if (!force) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    const m = h.match(/^#\/lesson\/([a-z0-9-]+)$/i);
    if (m) {
      renderLesson(m[1], prefix);
      if (!force && !pendingResume) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    const anchor = h.replace(/^#/, "");
    const wasHome = currentView === "home";
    if (!wasHome || force) {
      renderHome();
    }
    if (HOME_ANCHORS.includes(anchor)) {
      const target = document.getElementById(anchor);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (!wasHome && !force) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  window.addEventListener("hashchange", () => {
    const pageType = document.body.dataset.page || "home";
    if (pageType === "home" || pageType === "reference") {
      rerender();
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    applyAttrs();
    rerender({ force: true });
    renderOnboarding();
    if (window.FBC_EXT && window.FBC_EXT.initGlobals) {
      window.FBC_EXT.initGlobals({ state, t, esc, showToast });
    }
  });

  document.addEventListener("click", (e) => {
    const sBtn = e.target.closest("#globalSearchBtn, [data-open-search]");
    if (sBtn && window.FBC_EXT && window.FBC_EXT.openSearch) {
      e.preventDefault();
      window.FBC_EXT.openSearch({ state, t, esc });
    }
  });
})();
