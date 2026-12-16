/* =====================================================================
   Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত
   Encyclopedia, Global Search, Atlas Slider, Lightbox, Citations,
   Mode Depth Banner, Inline Glossary Tooltips & Reading Ergonomics
   (Zero external dependencies · Zero literal document/script tags)
   ===================================================================== */

(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const wc = (arr) =>
    Array.isArray(arr)
      ? arr.reduce((a, s) => a + String(s || "").trim().split(/\s+/).filter(Boolean).length, 0)
      : String(arr || "").trim().split(/\s+/).filter(Boolean).length;

  let activePopover = null;
  let searchOpen = false;
  let lightboxOpen = false;
  let lastCtx = null;

  /* ---------- 1. Reading Progress Bar (Lessons) ---------- */
  let progBarEl = null;
  function ensureProgBar() {
    if (progBarEl) return progBarEl;
    progBarEl = document.createElement("div");
    progBarEl.className = "read-prog-bar";
    progBarEl.setAttribute("aria-hidden", "true");
    progBarEl.innerHTML = `<div class="read-prog-fill" id="readProgFill"></div>`;
    document.body.appendChild(progBarEl);
    window.addEventListener(
      "scroll",
      () => {
        const fill = $("#readProgFill");
        if (!fill) return;
        const onLesson = !!$(".lesson-shell");
        progBarEl.style.display = onLesson ? "block" : "none";
        if (!onLesson) return;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        fill.style.width = `${Math.min(100, Math.max(0, (window.scrollY / max) * 100)).toFixed(1)}%`;
      },
      { passive: true }
    );
    return progBarEl;
  }

  function renderExploreStrip(state, esc, prefix) {
    const bn = state.lang === "bn";
    const p = prefix || "./";
    const enc = window.ENCYCLOPEDIA || {};
    const bnD = (v) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
    const psN = (enc.primarySources || []).length || 21;
    const tlN = (enc.timeline || []).length || 52;
    const ppN = (enc.people || []).length || 36;
    const glN = (enc.glossary || []).length || 64;
    const cards = [
      { href: `${p}index.html#/inquiries`, icon: "?", t: bn ? "প্রমাণ কোষ ও প্রশ্নোত্তর (২৫৮)" : "Evidence Bank (258 Q&A)", d: bn ? "পক্ষে-বিপক্ষে প্রমাণ ও স্ক্যান" : "Myth-checks, tables & scans" },
      { href: `${p}index.html#/sources`, icon: "❝", t: bn ? `মূল উৎসকক্ষ (${bnD(psN)})` : `Primary Sources (${psN})`, d: bn ? "প্রতি পৃষ্ঠায় ৫টি ও সমালোচনা" : "Paginated excerpts & caveats" },
      { href: `${p}index.html#/atlas`, icon: "◧", t: bn ? "মানচিত্র তুলনা (অ্যাটলাস)" : "Atlas Map Slider", d: bn ? "ড্র্যাগ, জুম ও প্যান করুন" : "Drag, zoom & pan plates" },
      { href: `${p}index.html#/timeline`, icon: "⎯", t: bn ? `কালরেখা (${bnD(tlN)})` : `Master Timeline (${tlN})`, d: bn ? "৫০,০০০ পূর্বে থেকে ২০২৬" : "50k BP to 2026 CE" },
      { href: `${p}index.html#/themes`, icon: "◈", t: bn ? "বিশেষ অধ্যায় (৫)" : "Deep Themes (5)", d: bn ? "নারী · আদিবাসী · নদী" : "Women · Indigenous · WB" },
      { href: `${p}index.html#/people`, icon: "◉", t: bn ? `ব্যক্তিত্ব (${bnD(ppN)})` : `Biographies (${ppN})`, d: bn ? "মূল্যায়ন ও বিতর্কসহ" : "Profiles & debates" },
      { href: `${p}index.html#/glossary`, icon: "Aa", t: bn ? `পরিভাষা (${bnD(glN)})` : `Glossary (${glN})`, d: bn ? "খোঁজার সুবিধা ও ব্যাখ্যা" : "Searchable definitions" },
      { href: `${p}index.html#/syllabus`, icon: "⎙", t: bn ? "PDF পাঠ্যক্রম ও গাইড" : "PDF Syllabus Builder", d: bn ? "৩টি প্রিন্ট টেমপ্লেট" : "3 print templates" },
      { href: `${p}index.html#/progress`, icon: "▦", t: bn ? "পড়ার ডেস্ক ও ব্যাকআপ" : "Study Desk & Backup", d: bn ? "নোট, স্কোর ও JSON" : "Notes, scores & JSON" },
      { href: `${p}reference.html`, icon: "▤", t: bn ? "গ্রন্থাগার ও মানচিত্র" : "Library & Maps", d: bn ? "বাংলা-সমর্থিত কার্ড ও পেজিং" : "Paginated 239 sources" }
    ];
    return `<section class="explore-band" aria-label="${bn ? "অন্বেষণ ও টুলস" : "Explore and tools"}">
      <div class="explore-band-head">
        <strong>${bn ? "আরও অন্বেষণ ও কার্যকরী টুলস" : "Explore More & Research Tools"}</strong>
        <span>${bn ? "এক ক্লিকেই মূল উৎস, মানচিত্র তুলনা, কালরেখা ও PDF পাঠ্যক্রমে যান" : "Jump directly into primary sources, map comparison, timelines & PDF builders"}</span>
      </div>
      <div class="explore-cards">
        ${cards.map((c) => `<a class="explore-card" href="${c.href}"><span class="ec-ico" aria-hidden="true">${c.icon}</span><div><strong>${esc(c.t)}</strong><small>${esc(c.d)}</small></div></a>`).join("")}
      </div>
    </section>`;
  }

  /* ---------- 2. Inline Glossary Auto-Linker + Tooltip Popover ---------- */
  function closePopover() {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
  }

  function showGlossaryPopover(el, termObj, state, t, esc) {
    closePopover();
    const bn = state.lang === "bn";
    const pop = document.createElement("div");
    pop.className = "g-popover";
    pop.setAttribute("role", "dialog");
    pop.innerHTML = `
      <div class="g-pop-head">
        <strong>${esc(t(termObj.term))}</strong>
        <button type="button" class="g-pop-x" aria-label="Close">×</button>
      </div>
      <p>${esc(t(termObj.def))}</p>
      <a href="#/glossary" class="g-pop-link">${bn ? `সব ${(window.ENCYCLOPEDIA?.glossary||[]).length}টি পরিভাষা দেখুন →` : `Browse all ${(window.ENCYCLOPEDIA?.glossary||[]).length} glossary terms →`}</a>`;
    document.body.appendChild(pop);
    activePopover = pop;

    const r = el.getBoundingClientRect();
    const pw = Math.min(310, window.innerWidth - 24);
    pop.style.width = `${pw}px`;
    const left = Math.max(12, Math.min(window.innerWidth - pw - 12, r.left + r.width / 2 - pw / 2));
    const top = r.bottom + 8 + 140 > window.innerHeight ? Math.max(60, r.top - 135) : r.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    pop.querySelector(".g-pop-x").addEventListener("click", closePopover);
    pop.querySelector(".g-pop-link").addEventListener("click", closePopover);
  }

  function linkGlossaryInProse(root, state, t, esc) {
    const enc = window.ENCYCLOPEDIA;
    if (!root || !enc || !enc.glossary) return;
    const seen = new Set();
    const terms = [];
    enc.glossary.forEach((g) => {
      (g.match || []).forEach((m) => {
        if (m && m.trim().length >= 3) terms.push({ m: m.trim(), g });
      });
    });
    terms.sort((a, b) => b.m.length - a.m.length);

    root.querySelectorAll("p").forEach((p) => {
      let html = p.innerHTML;
      // Only link plain text segments (skip already injected buttons/tags)
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) {
        if (n.parentElement && !n.parentElement.closest("button,a,.g-term")) nodes.push(n);
      }
      nodes.forEach((textNode) => {
        const val = textNode.nodeValue;
        for (const item of terms) {
          if (seen.has(item.g.id)) continue;
          const isAscii = /^[A-Za-z0-9\s\-']+$/.test(item.m);
          const escM = item.m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const re = isAscii ? new RegExp(`\\b(${escM})\\b`, "i") : new RegExp(`(${escM})`);
          const match = val.match(re);
          if (match) {
            seen.add(item.g.id);
            const idx = match.index;
            const before = document.createTextNode(val.slice(0, idx));
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "g-term";
            btn.textContent = match[0];
            btn.dataset.gid = item.g.id;
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              showGlossaryPopover(btn, item.g, state, t, esc);
            });
            const after = document.createTextNode(val.slice(idx + match[0].length));
            const frag = document.createDocumentFragment();
            frag.appendChild(before);
            frag.appendChild(btn);
            frag.appendChild(after);
            textNode.parentNode.replaceChild(frag, textNode);
            break;
          }
        }
      });
      void html;
    });
  }

  /* ---------- 3. Citation Generator Modal (APA / Chicago / BibTeX) ---------- */
  function openCiteModal(lesson, state, t, esc, showToast) {
    const existing = $("#citeModalBack");
    if (existing) existing.remove();
    const bn = state.lang === "bn";
    const year = (lesson.lastVerified || "2026-12-15").slice(0, 4);
    const title = lesson.title.en;
    const url = `https://tbahsan.github.io/FreeBengalChronicle/lessons/${lesson.slug}.html`;
    const key = `fbc_${lesson.num}_${lesson.slug.split("-")[1] || "ch"}_${year}`;

    const formats = {
      apa: `Ahsan, T. B. (Ed.). (${year}). Module ${lesson.num}: ${title}. Free Bengal Chronicle (muktā bāṁlāra itibr̥tta). ${url} (Last verified ${lesson.lastVerified || "2026-12-15"})`,
      chicago: `Ahsan, Tasneem Bin, ed. “Module ${lesson.num}: ${title}.” Free Bengal Chronicle. Last verified ${lesson.lastVerified || "2026-12-15"}. ${url}.`,
      bibtex: `@incollection{${key},\n  title     = {Module ${lesson.num}: ${title}},\n  editor    = {Ahsan, Tasneem Bin},\n  booktitle = {Free Bengal Chronicle},\n  year      = {${year}},\n  url       = {${url}},\n  note      = {Last verified ${lesson.lastVerified || "2026-12-15"}. CC BY-SA 4.0.}\n}`
    };

    const back = document.createElement("div");
    back.id = "citeModalBack";
    back.className = "modal-back";
    back.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Cite this chapter" style="max-width:620px;">
        <div class="g-pop-head" style="margin-bottom:10px;">
          <h3 style="margin:0;">${bn ? "এই অধ্যায়ের উদ্ধৃতি (Citation)" : "Cite This Chapter"}</h3>
          <button type="button" class="g-pop-x" id="citeCloseBtn" aria-label="Close">×</button>
        </div>
        <div class="ref-tabs" style="margin:0 0 12px;">
          <button type="button" class="ref-tab active" data-cfmt="apa">APA 7</button>
          <button type="button" class="ref-tab" data-cfmt="chicago">Chicago</button>
          <button type="button" class="ref-tab" data-cfmt="bibtex">BibTeX</button>
        </div>
        <pre class="cite-pre" id="citePre">${esc(formats.apa)}</pre>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button type="button" class="btn btn-primary btn-sm" id="citeCopyBtn">${bn ? "কপি করুন" : "Copy Citation"}</button>
        </div>
      </div>`;
    document.body.appendChild(back);

    let cur = "apa";
    back.querySelectorAll("[data-cfmt]").forEach((b) =>
      b.addEventListener("click", () => {
        cur = b.dataset.cfmt;
        back.querySelectorAll("[data-cfmt]").forEach((x) => x.classList.toggle("active", x === b));
        $("#citePre").textContent = formats[cur];
      })
    );
    $("#citeCopyBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(formats[cur]);
        showToast(bn ? "উদ্ধৃতি কপি হয়েছে!" : `${cur.toUpperCase()} citation copied!`);
      } catch {
        const range = document.createRange();
        range.selectNodeContents($("#citePre"));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        showToast(bn ? "টেক্সট নির্বাচন করা হয়েছে, Ctrl+C চাপুন" : "Selected, press Ctrl+C");
      }
    });
    $("#citeCloseBtn").addEventListener("click", () => back.remove());
    back.addEventListener("click", (e) => {
      if (e.target === back) back.remove();
    });
  }

  /* ---------- 4. Lesson Enhancements (Mode Banner, TOC, Verified, Changelog, Cite, Tooltips) ---------- */
  function enhanceLesson(ctx) {
    lastCtx = ctx;
    const { lesson: L, prefix, state, t, esc, showToast } = ctx;
    const bn = state.lang === "bn";
    const shell = $(".lesson-shell");
    if (!shell) return;
    ensureProgBar();
    progBarEl.style.display = "block";
    closePopover();

    // Assign section IDs cleanly for TOC jumping
    const daily = $(".daily-box", shell);
    const voice = $(".voice-box, .voice-quote", shell);
    const conflict = $(".conflict-sec, .conflicts-wrap", shell) || [...shell.querySelectorAll("section")].find((s) => /Competing|বিতর্ক|দৃষ্টিভঙ্গি/.test(s.textContent));
    const deepBox = $(".deep-dive-box", shell);
    const quizBox = $(".quiz-box", shell);
    const readingBox = $(".reading-list", shell)?.closest("section");
    const prose = $(".lesson-prose", shell);

    if (prose && !prose.id) prose.id = "sec-narrative";
    if (daily && !daily.id) daily.id = "sec-daily";
    if (voice && !voice.id) voice.id = "sec-voice";
    if (conflict && !conflict.id) conflict.id = "sec-debates";
    if (deepBox && !deepBox.id) deepBox.id = "sec-deep";
    if (quizBox && !quizBox.id) quizBox.id = "sec-quiz";
    if (readingBox && !readingBox.id) readingBox.id = "sec-readings";

    // Build Mode Depth Banner + Last Verified + Cite button + Jump TOC right above narrative
    const cw = wc(L.narrative.curious.en);
    const dw = wc(L.narrative.deepdive.en);
    const sw = wc(L.narrative.scholarly.en);
    const curWords = state.mode === "curious" ? cw : state.mode === "deepdive" ? dw : sw;
    const curMins = Math.max(2, Math.round(curWords / 180));
    const modeLabel =
      state.mode === "curious"
        ? bn ? "সহজ পাঠ, গল্পভিত্তিক ভূমিকা" : "Curious Reader, story-first overview"
        : state.mode === "deepdive"
        ? bn ? "গভীর পাঠ, কারণ, সমাজ ও প্রমাণ" : "Deep Dive, causes, marginalized threads & evidence"
        : bn ? "গবেষণা, ইতিহাসতত্ত্ব, সূত্র-পক্ষপাত ও বিতর্ক" : "Scholarly, historiography, provenance & disputes";

    const bar = document.createElement("div");
    bar.className = "lesson-meta-bar";
    bar.innerHTML = `
      <div class="mode-banner">
        <div>
          <span class="badge badge-live">${bn ? "যাচাইকৃত" : "Verified"} ${esc(L.lastVerified || "2026-12-01")}</span>
          <strong style="margin-left:8px;">${esc(modeLabel)}</strong>
          <span class="mb-wc">· ~${curWords}w EN (${bn ? "প্রায়" : "~"}${curMins} min) · ${bn ? "স্তর:" : "Scale:"} ${cw}w / ${dw}w / ${sw}w</span>
        </div>
        <div class="mb-actions">
          <div class="fs-btns" role="group" aria-label="Text size">
            <button type="button" data-fs="down" title="Smaller text">A−</button>
            <button type="button" data-fs="reset" title="Reset text size">A</button>
            <button type="button" data-fs="up" title="Larger text">A+</button>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="citeLessonBtn">❝ ${bn ? "উদ্ধৃতি (Cite)" : "Cite"}</button>
        </div>
      </div>
      <nav class="lesson-toc" aria-label="Jump to section">
        ${prose ? `<a href="#sec-narrative" data-toc="sec-narrative">${bn ? "মূল পাঠ" : "Narrative"}</a>` : ""}
        ${daily ? `<a href="#sec-daily" data-toc="sec-daily">${bn ? "দৈনন্দিন জীবন" : "Daily Life"}</a>` : ""}
        ${voice ? `<a href="#sec-voice" data-toc="sec-voice">${bn ? "প্রাথমিক ভাষ্য" : "Voice"}</a>` : ""}
        ${conflict ? `<a href="#sec-debates" data-toc="sec-debates">${bn ? "ভিন্ন মত" : "Debates"}</a>` : ""}
        ${quizBox ? `<a href="#sec-quiz" data-toc="sec-quiz">${bn ? "কুইজ" : "Quiz"}</a>` : ""}
        ${readingBox ? `<a href="#sec-readings" data-toc="sec-readings">${bn ? "সূত্র" : "Sources"}</a>` : ""}
        <a href="${prefix}index.html#/sources">${bn ? "উৎসকক্ষ ↗" : "Reading Room ↗"}</a>
      </nav>`;

    if (prose && prose.parentElement) {
      prose.parentElement.insertBefore(bar, prose);
    }
    bar.querySelector("#citeLessonBtn")?.addEventListener("click", () =>
      openCiteModal(L, state, t, esc, showToast)
    );
    const applyFontScale = (s) => {
      const clamped = Math.max(0.88, Math.min(1.3, s));
      try { localStorage.setItem("fbc_font_scale", String(clamped)); } catch (e) {}
      if (prose) prose.style.fontSize = `${clamped}em`;
    };
    try {
      const savedFs = parseFloat(localStorage.getItem("fbc_font_scale") || "1");
      if (savedFs && savedFs !== 1) applyFontScale(savedFs);
    } catch (e) {}
    bar.querySelectorAll("[data-fs]").forEach((btn) =>
      btn.addEventListener("click", () => {
        let cur = 1;
        try { cur = parseFloat(localStorage.getItem("fbc_font_scale") || "1") || 1; } catch (e) {}
        if (btn.dataset.fs === "down") applyFontScale(cur - 0.08);
        else if (btn.dataset.fs === "up") applyFontScale(cur + 0.08);
        else applyFontScale(1);
      })
    );
    bar.querySelectorAll("[data-toc]").forEach((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const target = document.getElementById(a.dataset.toc);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      })
    );

    // Inline glossary tooltips inside lesson prose
    if (prose) linkGlossaryInProse(prose, state, t, esc);

    // Deepened v3.0 Key Events Timeline & Missing Angles inside every lesson
    if (Array.isArray(L.keyEvents) && L.keyEvents.length && !$(".lesson-events-box", shell)) {
      const evBox = document.createElement("section");
      evBox.className = "lesson-events-box";
      evBox.id = "sec-events";
      evBox.innerHTML = `
        <h3>${bn ? "গুরুত্বপূর্ণ তারিখ ও ঘটনাপ্রবাহ" : "Key Dates & Milestones"}</h3>
        <div class="lesson-events-grid">
          ${L.keyEvents.map((ev) => `<div class="lev-item"><span class="lev-date">${esc(ev.d)}</span><p>${esc(t(ev.t))}</p></div>`).join("")}
        </div>`;
      if (daily && daily.parentElement) daily.parentElement.insertBefore(evBox, daily);
    }
    if (Array.isArray(L.missingAngles) && L.missingAngles.length && !$(".lesson-angles-box", shell)) {
      const angBox = document.createElement("section");
      angBox.className = "lesson-angles-box";
      angBox.id = "sec-angles";
      angBox.innerHTML = `
        <h3>${bn ? "প্রচলিত পাঠ্যবইয়ে যা প্রায়ই বাদ পড়ে" : "Often Missed in Standard Textbooks"}</h3>
        <div class="lesson-angles-grid">
          ${L.missingAngles.map((a) => `<article class="lang-card"><h4>${esc(t(a.h))}</h4><p>${esc(t(a.b))}</p></article>`).join("")}
        </div>`;
      if (voice && voice.parentElement) voice.parentElement.insertBefore(angBox, voice.nextSibling);
    }
    const footEl = $(".lesson-foot", shell);
    if (footEl && !$(".explore-band", shell)) {
      const wrap = document.createElement("div");
      wrap.innerHTML = renderExploreStrip(state, esc, prefix);
      if (wrap.firstElementChild) footEl.parentElement.insertBefore(wrap.firstElementChild, footEl.nextSibling);
    }

    // Research Transparency: "What changed / disputed numbers" drawer before footer
    const foot = $(".lesson-foot", shell);
    if (foot && Array.isArray(L.changelog) && L.changelog.length > 0 && !$(".changelog-box", shell)) {
      const box = document.createElement("details");
      box.className = "changelog-box";
      box.innerHTML = `
        <summary>${bn ? "গবেষণা স্বচ্ছতা: পরিবর্তনের লগ ও বিতর্কিত সংখ্যা" : "Research Transparency: What Changed & Disputed Numbers"} (${L.changelog.length})</summary>
        <ul>
          ${L.changelog
            .map(
              (c) => `<li><span class="cl-tag">${esc(c.date)}</span> ${esc(t(c.note))}</li>`
            )
            .join("")}
        </ul>`;
      foot.parentElement.insertBefore(box, foot);
    }
  }

  const escLocal = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const trimWords = (s, max = 112) => {
    const str = String(s ?? "").trim();
    if (str.length <= max) return str;
    const cut = str.slice(0, max);
    const idx = cut.lastIndexOf(" ");
    return (idx > 48 ? cut.slice(0, idx) : cut).replace(/[.,;:, -]+$/, "") + "…";
  };

  /* ---------- 5. Zoomable Map Lightbox ---------- */
  function openLightbox(src, alt) {
    if (lightboxOpen) return;
    lightboxOpen = true;
    const back = document.createElement("div");
    back.className = "lightbox-back";
    back.id = "mapLightbox";
    back.setAttribute("role", "dialog");
    back.setAttribute("aria-modal", "true");
    let scale = 1;
    const safeSrc = escLocal(src);
    const safeAlt = escLocal(alt || "Historical Plate");
    back.innerHTML = `
      <div class="lightbox-toolbar">
        <span class="lb-title">${safeAlt}</span>
        <div class="lb-btns">
          <button type="button" id="lbZoomOut" aria-label="Zoom out">−</button>
          <span id="lbPct">100%</span>
          <button type="button" id="lbZoomIn" aria-label="Zoom in">+</button>
          <button type="button" id="lbClose" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="lightbox-stage">
        <img src="${safeSrc}" alt="${safeAlt}" id="lbImg" />
      </div>`;
    document.body.appendChild(back);
    const img = $("#lbImg", back);
    const pct = $("#lbPct", back);
    const setScale = (s) => {
      scale = Math.max(0.75, Math.min(3.5, s));
      img.style.transform = `scale(${scale})`;
      pct.textContent = `${Math.round(scale * 100)}%`;
    };
    $("#lbZoomIn", back).addEventListener("click", () => setScale(scale + 0.4));
    $("#lbZoomOut", back).addEventListener("click", () => setScale(scale - 0.4));
    const close = () => {
      back.remove();
      lightboxOpen = false;
    };
    $("#lbClose", back).addEventListener("click", close);
    back.addEventListener("click", (e) => {
      if (e.target === back || e.target.classList.contains("lightbox-stage")) close();
    });
  }

  /* ---------- 6. Global Search Modal (Ctrl+K or /) ---------- */
  function buildSearchIndex(t) {
    const out = [];
    (window.LESSONS || []).forEach((L) => {
      out.push({
        type: "Lesson",
        title: `${L.num}. ${t(L.title)}`,
        sub: `${L.period.en || L.period} · ${t(L.subtitle)}`,
        href: `#/lesson/${L.slug}`
      });
    });
    const enc = window.ENCYCLOPEDIA;
    if (enc) {
      (enc.primarySources || []).forEach((ps) => {
        out.push({
          type: "Primary Source",
          title: `${t(ps.author)} (${ps.era})`,
          sub: `${t(ps.work)}, ${trimWords(t(ps.missingOrWrong), 108)}`,
          href: `#/sources`
        });
      });
      (enc.people || []).forEach((pp) => {
        out.push({
          type: "Biography",
          title: `${t(pp.name)} (${pp.dates})`,
          sub: `${t(pp.role)}, ${trimWords(t(pp.bio), 108)}`,
          href: `#/people`
        });
      });
      (enc.glossary || []).forEach((g) => {
        out.push({
          type: "Glossary",
          title: t(g.term),
          sub: t(g.def),
          href: `#/glossary`
        });
      });
      (enc.themes || []).forEach((th) => {
        out.push({
          type: "Theme",
          title: t(th.title),
          sub: t(th.lead),
          href: `#/themes`
        });
      });
      (enc.timeline || []).forEach((ev) => {
        out.push({
          type: "Timeline",
          title: `${ev.date} · ${t(ev.title)}`,
          sub: `${t(ev.note)} (Mod ${ev.mod})`,
          href: `#/timeline`
        });
      });
    }
    if (window.INQUIRIES_DB && Array.isArray(window.INQUIRIES_DB.items)) {
      const enMap = window.INQUIRIES_EN || {};
      window.INQUIRIES_DB.items.forEach((it) => {
        const tr = enMap[it.id] || {};
        out.push({
          type: "Evidence Q&A",
          title: it.id + ": " + t({ en: tr.q || it.q, bn: it.q }),
          sub: trimWords(t({ en: tr.a || it.answer, bn: it.answer }), 110) + (tr.q ? " · " + it.q.slice(0, 42) : ""),
          href: "#/inquiries"
        });
      });
    }
    if (typeof RESOURCES !== "undefined" && Array.isArray(RESOURCES)) {
      RESOURCES.forEach((r) => {
        out.push({
          type: r.free ? "Open Source" : "Library",
          title: r.t,
          sub: `${r.a || ""} ${r.y || ""}, ${trimWords(r.d || "", 108)}`,
          href: r.u,
          ext: true
        });
      });
    }
    return out;
  }

  function openSearch(ctx) {
    if (searchOpen) return;
    searchOpen = true;
    const { state, t, esc } = ctx;
    const bn = state.lang === "bn";
    const idx = buildSearchIndex(t);

    const back = document.createElement("div");
    back.className = "modal-back";
    back.id = "globalSearchBack";
    back.innerHTML = `
      <div class="modal-card search-modal" role="dialog" aria-modal="true" aria-label="Global Search">
        <div class="search-head">
          <input type="search" id="gsInput" placeholder="${bn ? "খুঁজুন: ইবনে বতুতা, ১৯৪৩, জমিদার, রোকেয়া, তিস্তা, এলডিসি..." : "Search lessons, primary sources, people, glossary, maps..."}" autofocus />
          <button type="button" class="g-pop-x" id="gsClose" aria-label="Close">✕</button>
        </div>
        <div class="search-results" id="gsResults"></div>
        <div class="search-foot">
          <span>${idx.length} ${bn ? "টি স্থানীয় ও গ্রন্থাগার এন্ট্রি" : "indexed entries (offline + library)"}</span>
          <span>ESC ${bn ? "বন্ধ করতে" : "to close"}</span>
        </div>
      </div>`;
    document.body.appendChild(back);
    const input = $("#gsInput", back);
    const res = $("#gsResults", back);

    const close = () => {
      back.remove();
      searchOpen = false;
    };

    const paint = () => {
      const q = input.value.trim().toLowerCase();
      const hits = q
        ? idx.filter((x) => `${x.type} ${x.title} ${x.sub}`.toLowerCase().includes(q)).slice(0, 24)
        : idx.slice(0, 12);
      res.innerHTML = hits.length
        ? hits
            .map(
              (h) => `
          <a class="gs-row" href="${esc(h.href)}" ${h.ext ? 'target="_blank" rel="noopener"' : ""}>
            <span class="gs-tag">${esc(h.type)}</span>
            <strong>${esc(h.title)}${h.ext ? " ↗" : ""}</strong>
            <small>${esc(h.sub)}</small>
          </a>`
            )
            .join("")
        : `<p style="padding:18px;color:var(--muted);text-align:center;">${bn ? "কোনো মিল পাওয়া যায়নি।" : "No matching entries."}</p>`;
      res.querySelectorAll("a:not([target])").forEach((a) => a.addEventListener("click", close));
    };

    input.addEventListener("input", paint);
    $("#gsClose", back).addEventListener("click", close);
    back.addEventListener("click", (e) => {
      if (e.target === back) close();
    });
    paint();
    setTimeout(() => input.focus(), 20);
  }

  /* ---------- 7. Five New Encyclopedia Views ---------- */
  function renderSources(app, { state, t, esc }) {
    const bn = state.lang === "bn";
    const items = (window.ENCYCLOPEDIA && window.ENCYCLOPEDIA.primarySources) || [];
    const lessons = window.LESSONS || [];
    const PER_PAGE = 5;
    let page = 1;
    let modFilter = "all";
    let query = "";

    const eraOpts = [...new Set(items.map((x) => (x.module || "").slice(0, 2)).filter(Boolean))].sort();
    const resolveMod = (m) => lessons.find((l) => l.slug === m || l.num === m);

    const paint = () => {
      const q = query.trim().toLowerCase();
      const filtered = items.filter((ps) => {
        if (modFilter !== "all" && (ps.module || "").slice(0, 2) !== modFilter) return false;
        if (!q) return true;
        return `${ps.era} ${ps.author.en} ${ps.author.bn} ${ps.work.en} ${ps.work.bn} ${ps.excerpt.en} ${ps.excerpt.bn} ${ps.missingOrWrong.en} ${ps.missingOrWrong.bn}`.toLowerCase().includes(q);
      });
      const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
      if (page > totalPages) page = totalPages;
      const start = (page - 1) * PER_PAGE;
      const slice = filtered.slice(start, start + PER_PAGE);

      const pagerHTML = totalPages > 1
        ? `<div class="pager" role="navigation" aria-label="${bn ? "পৃষ্ঠা পরিবর্তন" : "Pagination"}">
            <button type="button" class="pager-btn" data-pg="${page - 1}" ${page <= 1 ? "disabled" : ""}>${bn ? "← পূর্ববর্তী" : "← Prev"}</button>
            <div class="pager-nums">
              ${Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => `<button type="button" class="pager-num ${n === page ? "active" : ""}" data-pg="${n}" ${n === page ? 'aria-current="page"' : ""}>${n}</button>`).join("")}
            </div>
            <button type="button" class="pager-btn" data-pg="${page + 1}" ${page >= totalPages ? "disabled" : ""}>${bn ? "পরবর্তী →" : "Next →"}</button>
          </div>`
        : "";

      $("#psCount").textContent = filtered.length
        ? (bn
            ? `মোট ${filtered.length}টি উৎসের মধ্যে ${start + 1} থেকে ${Math.min(start + PER_PAGE, filtered.length)} নম্বর দেখানো হচ্ছে (পৃষ্ঠা ${page}/${totalPages})`
            : `Showing ${start + 1} to ${Math.min(start + PER_PAGE, filtered.length)} of ${filtered.length} primary sources (Page ${page} of ${totalPages})`)
        : (bn ? "কোনো উৎস পাওয়া যায়নি।" : "No matching primary sources.");

      $("#psTopPager").innerHTML = pagerHTML;
      $("#psBottomPager").innerHTML = pagerHTML;
      $("#psList").innerHTML = slice.length
        ? slice.map((ps) => {
            const mod = resolveMod(ps.module);
            const href = mod ? `#/lesson/${esc(mod.slug)}` : "#/timeline";
            return `<article class="ps-card">
              <div class="ps-meta">
                <span class="badge badge-live">${esc(ps.era)}</span>
                <span>${esc(t(ps.excerptType))}</span>
                <a href="${href}">${mod ? (bn ? `অধ্যায় ${esc(mod.num)} →` : `Module ${esc(mod.num)} →`) : (bn ? "কালরেখা →" : "Timeline →")}</a>
              </div>
              <h3>${esc(t(ps.author))}</h3>
              <div class="ps-work">${esc(t(ps.work))}</div>
              <div class="ps-split">
                <div class="ps-col ps-col-text">
                  <small>${bn ? "মূল উদ্ধৃতি / দলিল" : "Passage / Record"}</small>
                  <blockquote>${esc(t(ps.excerpt))}</blockquote>
                  <p class="ps-ctx">${esc(t(ps.context))}</p>
                </div>
                <div class="ps-col ps-col-crit">
                  <small>${bn ? "যা বাদ পড়েছে বা প্রশ্নবিদ্ধ" : "What Was Wrong / Left Out"}</small>
                  <p>${esc(t(ps.missingOrWrong))}</p>
                </div>
              </div>
              <div class="ps-foot">
                <a href="${esc(ps.sourceUrl)}" target="_blank" rel="noopener">${bn ? "মূল / আর্কাইভ সূত্র ↗" : "Archive / Source ↗"}</a>
              </div>
            </article>`;
          }).join("")
        : `<div class="empty-note">${bn ? "আপনার অনুসন্ধানের সাথে কোনো উৎস মেলেনি।" : "No sources match this filter."}</div>`;

      app.querySelectorAll("[data-pg]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const nextP = Number(btn.dataset.pg);
          if (nextP < 1 || nextP > totalPages || nextP === page) return;
          page = nextP;
          paint();
          $("#psCount").scrollIntoView({ behavior: "smooth", block: "start" });
        })
      );
    };

    app.innerHTML = `
      <div class="wrap enc-wrap">
        <div class="sec-head" style="margin-top:6px;">
          <div>
            <span class="sec-kicker">${bn ? `পাঠ্যকক্ষ · ${items.length}টি মূল দলিল (প্রতি পৃষ্ঠায় ৫টি)` : `On-Site Reading Room · ${items.length} Primary Texts (5 per page)`}</span>
            <h1>${bn ? "প্রাথমিক উৎস ও সমালোচনা পাঠকক্ষ" : "Primary Source Reading Room"}</h1>
            <p class="sec-sub">${bn ? "প্রতিটি উদ্ধৃতি বা মূল সারসংক্ষেপের পাশে লেখা আছে ‘লেখক কী বাদ দিয়েছেন বা কোথায় পক্ষপাত ছিল’ যাতে শিক্ষার্থীরা কোনো একক সূত্রকে অন্ধভাবে না ধরে।" : "Every passage sits side-by-side with 'What this author got wrong / left out', teaching readers to interrogate primary records instead of treating them as neutral truth."}</p>
          </div>
          <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
        </div>
        <div class="filter-bar">
          <input type="search" id="psSearch" placeholder="${bn ? "লেখক, সাল বা দলিল খুঁজুন (যেমন: মহাস্থান, রবীন্দ্রনাথ, ১৯৪০)..." : "Search author, year, or topic (e.g. Mahasthan, Tagore, 1940)..."}" />
          <select id="psModFilter" aria-label="${bn ? "অধ্যায় অনুযায়ী বাছাই" : "Filter by module"}">
            <option value="all">${bn ? "সব অধ্যায়" : "All chapters"}</option>
            ${eraOpts.map((num) => {
              const l = lessons.find((x) => x.num === num);
              return `<option value="${num}">${l ? `${num}. ${esc(t(l.shortTitle || l.title))}` : `Module ${num}`}</option>`;
            }).join("")}
          </select>
        </div>
        <div class="pager-meta-row">
          <p class="lib-count" id="psCount" style="margin:0;"></p>
          <div id="psTopPager"></div>
        </div>
        <div class="ps-list" id="psList"></div>
        <div id="psBottomPager" style="margin-top:20px;"></div>
        ${renderExploreStrip(state, esc, "./")}
      </div>`;

    $("#psSearch").addEventListener("input", (e) => { query = e.target.value; page = 1; paint(); });
    $("#psModFilter").addEventListener("change", (e) => { modFilter = e.target.value; page = 1; paint(); });
    paint();
  }

  function renderThemes(app, { state, t, esc, sub }) {
    const bn = state.lang === "bn";
    const themes = (window.ENCYCLOPEDIA && window.ENCYCLOPEDIA.themes) || [];
    let activeId = sub && themes.some((x) => x.id === sub) ? sub : themes[0]?.id;

    const paint = () => {
      const th = themes.find((x) => x.id === activeId) || themes[0];
      app.innerHTML = `
        <div class="wrap enc-wrap">
          <div class="sec-head" style="margin-top:6px;">
            <div>
              <span class="sec-kicker">${bn ? "তুলনামূলক ও প্রান্তিক ধারা" : "Cross-Era Companions · 5 Deep Dives"}</span>
              <h1>${bn ? "নারী, আদিবাসী, পশ্চিমবঙ্গ, সংস্কৃতি ও নদী" : "Under-Covered Threads & Comparative Bengal"}</h1>
              <p class="sec-sub">${bn ? "রাজনৈতিক পাঠ্যবইয়ে প্রায়ই বাদ পড়া পাঁচটি মূল ধারা, এক জায়গায়, সম্পূর্ণ দ্বিভাষিক ও প্রমাণভিত্তিক।" : "Five essential threads often sidelined in textbook chronicles, kept directly on-site in both English and Bangla."}</p>
            </div>
            <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
          </div>
          <div class="ref-tabs" role="tablist">
            ${themes
              .map(
                (x) => `<button type="button" class="ref-tab ${x.id === th.id ? "active" : ""}" data-th="${esc(x.id)}">${esc(t(x.title))}</button>`
              )
              .join("")}
          </div>
          <article class="theme-panel">
            <span class="sec-kicker">${esc(t(th.kicker))}</span>
            <h2 style="margin:4px 0 8px;">${esc(t(th.title))}</h2>
            <p class="theme-lead">${esc(t(th.lead))}</p>
            ${
              th.scriptSteps
                ? `<div class="script-strip">
                    ${th.scriptSteps
                      .map((st) => {
                        const isBrahmi = /brahmi/i.test(st.name || "");
                        const glyph = isBrahmi
                          ? `<svg width="46" height="36" viewBox="0 0 46 36" aria-label="Brahmi ba-m" style="display:inline-block;vertical-align:middle;"><rect x="8" y="8" width="18" height="20" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="34" cy="10" r="3" fill="currentColor"/></svg>`
                          : esc(st.sample);
                        return `<div class="script-step">
                          <span class="script-glyph">${glyph}</span>
                          <strong>${esc(st.name)}</strong>
                          <small>${esc(st.era)}</small>
                          <p>${esc(t(st.note))}</p>
                        </div>`;
                      })
                      .join("")}
                  </div>`
                : ""
            }
            ${
              th.table
                ? `<div class="table-scroll">
                    <table class="cmp-table">
                      <thead><tr>${t(th.table.headers).map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
                      <tbody>${th.table.rows.map((row) => `<tr>${row.map((c) => `<td>${esc(t(c))}</td>`).join("")}</tr>`).join("")}</tbody>
                    </table>
                  </div>`
                : ""
            }
            <div class="theme-secs">
              ${(th.sections || [])
                .map(
                  (s) => `<section class="theme-sec">
                    <h3>${esc(t(s.h))}</h3>
                    <p>${esc(t(s.p))}</p>
                  </section>`
                )
                .join("")}
            </div>
            <div class="v-caveat" style="margin-top:18px;">${esc(t(th.caveat))}</div>
          </article>
          ${renderExploreStrip(state, esc, "./")}
        </div>`;

      app.querySelectorAll("[data-th]").forEach((b) =>
        b.addEventListener("click", () => {
          activeId = b.dataset.th;
          paint();
        })
      );
    };
    paint();
  }

  function renderAtlas(app, { prefix, state, esc }) {
    const bn = state.lang === "bn";
    const p = prefix || "./";
    const plates = [
      { id: "1550", label: bn ? "১৫৫০: জোয়াও ডি ব্যারোস" : "1550: Joao de Barros", src: `${p}maps/08-joao-de-barros-bengal-1550.jpg` },
      { id: "1776", label: bn ? "১৭৭৬: জেমস রেনেল (পুরনো ব্রহ্মপুত্র)" : "1776: James Rennell (Old Brahmaputra)", src: `${p}maps/10-james-rennell-bengal-bihar-1776.jpg` },
      { id: "1905", label: bn ? "১৯০৫: বঙ্গভঙ্গ মানচিত্র" : "1905: First Partition of Bengal", src: `${p}maps/12-partition-of-bengal-1905.jpg` },
      { id: "1947", label: bn ? "১৯৪৭: র‍্যাডক্লিফ লাইন" : "1947: Radcliffe Line Partition", src: `${p}maps/13-radcliffe-line-partition-1947.jpg` },
      { id: "1971", label: bn ? "১৯৭১: ১১টি সেক্টর (SVG)" : "1971: 11 Liberation War Sectors (SVG)", src: `${p}maps/plate-07-1971-sectors.svg` },
      { id: "modern", label: bn ? "আধুনিক: স্যাটেলাইট বদ্বীপ" : "Modern: Ganges Delta Satellite", src: `${p}maps/15-ganges-delta-satellite-modern.jpg` }
    ];

    let leftId = "1776";
    let rightId = "modern";
    let mode = "split";
    let pct = 50;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let tool = "slide"; // "slide" | "pan"

    const paint = () => {
      const L = plates.find((x) => x.id === leftId) || plates[0];
      const R = plates.find((x) => x.id === rightId) || plates[plates.length - 1];
      app.innerHTML = `
        <div class="wrap enc-wrap">
          <div class="sec-head" style="margin-top:6px;">
            <div>
              <span class="sec-kicker">${bn ? "ইন্টারঅ্যাক্টিভ ঐতিহাসিক মানচিত্র তুলনা" : "Interactive Historical Atlas"}</span>
              <h1>${bn ? "মানচিত্র তুলনা স্লাইডার (১৫৫০ থেকে আধুনিক)" : "Map Comparison Slider (1550 to Modern)"}</h1>
              <p class="sec-sub">${bn ? "মানচিত্রের ভেতরেই মাউস বা আঙুল টেনে তুলনা করুন! জুম বোতাম বা মাউসের চাকা ঘুরিয়ে বড় করুন এবং প্যান মোডে দুটো মানচিত্র একসাথে সরিয়ে দেখুন।" : "Drag directly inside the map with mouse or touch to compare plates. Zoom with buttons or mouse wheel, and switch to Pan mode to inspect rivers and borders together."}</p>
            </div>
            <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
          </div>
          <div class="atlas-controls">
            <label><span>${bn ? "বাম / নিচের মানচিত্র:" : "Left / Base:"}</span>
              <select id="atlasL">${plates.map((x) => `<option value="${x.id}" ${x.id === leftId ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select>
            </label>
            <label><span>${bn ? "ডান / উপরের মানচিত্র:" : "Right / Overlay:"}</span>
              <select id="atlasR">${plates.map((x) => `<option value="${x.id}" ${x.id === rightId ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select>
            </label>
            <div class="seg" role="group" aria-label="${bn ? "তুলনা ধরন" : "Comparison mode"}">
              <button type="button" data-amode="split" class="${mode === "split" ? "active" : ""}">${bn ? "পর্দা স্লাইডার" : "Split Curtain"}</button>
              <button type="button" data-amode="blend" class="${mode === "blend" ? "active" : ""}">${bn ? "স্বচ্ছ মিশ্রণ" : "Opacity Blend"}</button>
            </div>
          </div>

          <div class="atlas-toolbar">
            <div class="seg" role="group" aria-label="${bn ? "ড্র্যাগ মোড" : "Drag interaction"}">
              <button type="button" data-atool="slide" class="${tool === "slide" ? "active" : ""}">↔ ${bn ? "স্লাইডার ড্র্যাগ" : "Drag Divider"}</button>
              <button type="button" data-atool="pan" class="${tool === "pan" ? "active" : ""}">✥ ${bn ? "মানচিত্র সরান (Pan)" : "Pan Map"}</button>
            </div>
            <div class="atlas-zoom-bar" role="group" aria-label="${bn ? "জুম নিয়ন্ত্রণ" : "Zoom controls"}">
              <button type="button" id="atlasZoomOut" title="${bn ? "ছোট করুন" : "Zoom out"}">−</button>
              <span id="atlasZoomPct">${Math.round(zoom * 100)}%</span>
              <button type="button" id="atlasZoomIn" title="${bn ? "বড় করুন" : "Zoom in"}">+</button>
              <button type="button" id="atlasZoomReset" title="${bn ? "রিসেট করুন" : "Reset zoom"}">${bn ? "রিসেট" : "Reset"}</button>
            </div>
          </div>

          <div class="atlas-stage ${tool === "pan" ? "is-pan" : "is-slide"}" id="atlasStage" tabindex="0" aria-label="${bn ? "মানচিত্র তুলনার ক্ষেত্র: ড্র্যাগ করে তুলনা করুন" : "Map comparison stage: drag to slide or pan"}">
            <div class="atlas-viewport" id="atlasViewport" style="transform: translate(${panX}px, ${panY}px) scale(${zoom});">
              <img src="${L.src}" alt="${esc(L.label)}" class="atlas-img atlas-base" draggable="false" />
              <div class="atlas-overlay" id="atlasOverlay" style="${mode === "split" ? `clip-path: inset(0 0 0 ${pct}%);` : `opacity:${pct / 100};`}">
                <img src="${R.src}" alt="${esc(R.label)}" class="atlas-img" draggable="false" />
              </div>
            </div>
            ${mode === "split" ? `<div class="atlas-line" id="atlasLine" style="left:${pct}%;"><span class="atlas-handle">↔</span></div>` : ""}
            <span class="atlas-corner atlas-corner-l">${esc(L.label)}</span>
            <span class="atlas-corner atlas-corner-r">${esc(R.label)}</span>
          </div>

          <div class="atlas-slider-row">
            <span>${esc(L.label)}</span>
            <input type="range" id="atlasRange" min="0" max="100" value="${pct}" aria-label="Compare maps slider" />
            <span>${esc(R.label)}</span>
          </div>
          <p class="atlas-note">${bn ? "টিপস: সরাসরি মানচিত্রের ওপর মাউস চেপে বা আঙুল ছুঁয়ে বাম-ডানে টানুন। জুম >১০০% হলে ‘মানচিত্র সরান (Pan)’ বা Shift+ড্র্যাগ ব্যবহার করে সূক্ষ্ম নদী ও সীমান্ত দেখুন।" : "Tip: Drag anywhere on the map to move the divider. Zoom past 100% using the buttons or mouse wheel, then switch to Pan mode (or hold Shift while dragging) to explore rivers and borders closely."}</p>
          ${renderExploreStrip(state, esc, p)}
        </div>`;

      const stage = $("#atlasStage");
      const vp = $("#atlasViewport");
      const overlay = $("#atlasOverlay");
      const line = $("#atlasLine");
      const range = $("#atlasRange");
      const zPct = $("#atlasZoomPct");

      const clampPan = () => {
        const rect = stage.getBoundingClientRect();
        const maxX = Math.max(0, (rect.width * (zoom - 1)) / 2);
        const maxY = Math.max(0, (rect.height * (zoom - 1)) / 2);
        panX = Math.max(-maxX, Math.min(maxX, panX));
        panY = Math.max(-maxY, Math.min(maxY, panY));
      };

      const applyTransform = () => {
        clampPan();
        vp.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
        zPct.textContent = `${Math.round(zoom * 100)}%`;
        // Also convert screen divider pct to overlay clip-path in transformed viewport coords
        if (mode === "split") {
          const rect = stage.getBoundingClientRect();
          const screenX = (pct / 100) * rect.width;
          const localCenter = rect.width / 2;
          const localX = localCenter + (screenX - localCenter - panX) / zoom;
          const localPct = Math.max(0, Math.min(100, (localX / rect.width) * 100));
          overlay.style.clipPath = `inset(0 0 0 ${localPct}%)`;
          if (line) line.style.left = `${pct}%`;
        } else {
          overlay.style.opacity = String(pct / 100);
        }
      };

      const setPct = (next) => {
        pct = Math.max(0, Math.min(100, Math.round(next * 10) / 10));
        range.value = String(Math.round(pct));
        applyTransform();
      };

      const setZoom = (next) => {
        zoom = Math.max(1, Math.min(4, Math.round(next * 20) / 20));
        if (zoom === 1) { panX = 0; panY = 0; }
        applyTransform();
      };

      $("#atlasL").addEventListener("change", (e) => { leftId = e.target.value; paint(); });
      $("#atlasR").addEventListener("change", (e) => { rightId = e.target.value; paint(); });
      app.querySelectorAll("[data-amode]").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.amode; paint(); }));
      app.querySelectorAll("[data-atool]").forEach((b) => b.addEventListener("click", () => { tool = b.dataset.atool; paint(); }));
      $("#atlasZoomIn").addEventListener("click", () => setZoom(zoom + 0.35));
      $("#atlasZoomOut").addEventListener("click", () => setZoom(zoom - 0.35));
      $("#atlasZoomReset").addEventListener("click", () => { zoom = 1; panX = 0; panY = 0; pct = 50; range.value = "50"; applyTransform(); });
      range.addEventListener("input", () => setPct(Number(range.value)));

      let dragging = false;
      let dragMode = "slide";
      let startX = 0, startY = 0, startPX = 0, startPY = 0;

      const onPointerDown = (e) => {
        if (e.target.closest("button, select, input")) return;
        dragging = true;
        const onHandle = !!e.target.closest(".atlas-line");
        dragMode = onHandle ? "slide" : (e.shiftKey || tool === "pan") && zoom > 1 ? "pan" : (tool === "pan" ? "pan" : "slide");
        startX = e.clientX;
        startY = e.clientY;
        startPX = panX;
        startPY = panY;
        try { stage.setPointerCapture(e.pointerId); } catch {}
        if (dragMode === "slide") {
          const rect = stage.getBoundingClientRect();
          setPct(((e.clientX - rect.left) / rect.width) * 100);
        }
        e.preventDefault();
      };
      const onPointerMove = (e) => {
        if (!dragging) return;
        if (dragMode === "pan") {
          panX = startPX + (e.clientX - startX);
          panY = startPY + (e.clientY - startY);
          applyTransform();
        } else {
          const rect = stage.getBoundingClientRect();
          setPct(((e.clientX - rect.left) / rect.width) * 100);
        }
      };
      const onPointerUp = (e) => {
        if (!dragging) return;
        dragging = false;
        try { stage.releasePointerCapture(e.pointerId); } catch {}
      };
      stage.addEventListener("pointerdown", onPointerDown);
      stage.addEventListener("pointermove", onPointerMove);
      stage.addEventListener("pointerup", onPointerUp);
      stage.addEventListener("pointercancel", onPointerUp);

      stage.addEventListener("wheel", (e) => {
        e.preventDefault();
        setZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25));
      }, { passive: false });

      stage.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") setPct(pct - 4);
        else if (e.key === "ArrowRight") setPct(pct + 4);
        else if (e.key === "+" || e.key === "=") setZoom(zoom + 0.25);
        else if (e.key === "-") setZoom(zoom - 0.25);
      });

      applyTransform();
    };
    paint();
  }

  function renderPeople(app, { state, t, esc }) {
    const bn = state.lang === "bn";
    const items = (window.ENCYCLOPEDIA && window.ENCYCLOPEDIA.people) || [];
    let q = "";
    const paint = () => {
      const f = items.filter((p) => {
        if (!q) return true;
        return `${p.name.en} ${p.name.bn} ${p.role.en} ${p.role.bn} ${p.bio.en} ${p.bio.bn}`.toLowerCase().includes(q);
      });
      $("#peopleGrid").innerHTML = f
        .map(
          (p) => `
        <article class="bio-card">
          <div class="v-meta">${esc(p.dates)} · ${bn ? "অধ্যায়" : "Mod"} ${esc(p.era)}</div>
          <h3>${esc(t(p.name))}</h3>
          <div class="bio-role">${esc(t(p.role))}</div>
          <p>${esc(t(p.bio))}</p>
          <div class="v-caveat"><strong>${bn ? "মূল্যায়ন ও বিতর্ক:" : "Contested legacy:"}</strong> ${esc(t(p.legacy).replace(/^(Contested:\s*|বিতর্কিত:\s*)/i, ""))}</div>
        </article>`
        )
        .join("");
    };
    app.innerHTML = `
      <div class="wrap enc-wrap">
        <div class="sec-head" style="margin-top:6px;">
          <div>
            <span class="sec-kicker">${bn ? `চরিতকোষ · ${items.length} জন` : `Biographical Profiles · ${items.length} Key Figures`}</span>
            <h1>${bn ? "বাংলার প্রধান ঐতিহাসিক ব্যক্তিত্ব" : "Key Figures Across Eras"}</h1>
            <p class="sec-sub">${bn ? "শের শাহ, ঈসা খাঁ ও সিরাজউদ্দৌলা থেকে বেগম রোকেয়া, ফজলুল হক, ভাসানী, মুজিব, জিয়া, খালেদা জিয়া, হাসিনা, ইউনূস ও তারেক রহমান, প্রত্যেকের সাথে ভিন্ন দৃষ্টিভঙ্গি ও বিতর্ক যুক্ত।" : "Concise bilingual reference cards for recurring figures from Sher Shah Suri to 2026, each paired with how historians and critics contest their legacy."}</p>
          </div>
          <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
        </div>
        <div class="filter-bar"><input type="search" id="peopleSearch" placeholder="${bn ? "নাম বা ভূমিকা খুঁজুন..." : "Filter by name, era, or role..."}" /></div>
        <div class="bio-grid" id="peopleGrid"></div>
        ${renderExploreStrip(state, esc, "./")}
      </div>`;
    $("#peopleSearch").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); paint(); });
    paint();
  }

  function renderGlossaryPage(app, { state, t, esc }) {
    const bn = state.lang === "bn";
    const items = (window.ENCYCLOPEDIA && window.ENCYCLOPEDIA.glossary) || [];
    let q = "";
    const paint = () => {
      const f = items.filter((g) => !q || `${g.term.en} ${g.term.bn} ${g.def.en} ${g.def.bn}`.toLowerCase().includes(q));
      $("#glCount").textContent = bn ? `দেখানো হচ্ছে ${f.length}টি (মোট ${items.length}টি)` : `Showing ${f.length} of ${items.length} terms`;
      $("#glGrid").innerHTML = f
        .map(
          (g) => `<article class="gloss-card"><strong>${esc(t(g.term))}</strong><p>${esc(t(g.def))}</p></article>`
        )
        .join("");
    };
    app.innerHTML = `
      <div class="wrap enc-wrap">
        <div class="sec-head" style="margin-top:6px;">
          <div>
            <span class="sec-kicker">${bn ? "শব্দকোষ ও পরিভাষা" : "Clickable Terminology Reference"}</span>
            <h1>${bn ? `বাংলার ইতিহাস পরিভাষা (${items.length}টি শব্দ)` : `Expanded Bengal History Glossary (${items.length} Terms)`}</h1>
            <p class="sec-sub">${bn ? "প্রতিটি অধ্যায়ের মূল লেখায় এ শব্দগুলো ক্লিকযোগ্য, পড়া না ছেড়েই তাৎক্ষণিক ব্যাখ্যা পাওয়া যায়।" : "Every term below auto-links inside lesson paragraphs for instant hover/tap definitions without losing your reading spot."}</p>
          </div>
          <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
        </div>
        <div class="filter-bar"><input type="search" id="glSearch" placeholder="${bn ? "পরিভাষা খুঁজুন (যেমন: জমিদার, টঙ্কা, তেভাগা, এলডিসি)..." : "Search terms (e.g. Zamindar, Tanka, Tebhaga, Birangona, LDC)..."}" /></div>
        <p class="lib-count" id="glCount"></p>
        <div class="gloss-grid" id="glGrid"></div>
        ${renderExploreStrip(state, esc, "./")}
      </div>`;
    $("#glSearch").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); paint(); });
    paint();
  }

  function renderTimeline(app, { state, t, esc }) {
    const bn = state.lang === "bn";
    const events = (window.ENCYCLOPEDIA && window.ENCYCLOPEDIA.timeline) || [];
    const cats = [
      ["all", bn ? "সব ধারা" : "All Tracks"],
      ["politics", bn ? "রাষ্ট্র ও রাজনীতি" : "Politics & States"],
      ["economy", bn ? "অর্থনীতি ও কারুশিল্প" : "Economy & Craft"],
      ["culture", bn ? "সংস্কৃতি ও চিন্তা" : "Culture & Thought"],
      ["rivers", bn ? "নদী, জলবায়ু ও দুর্ভিক্ষ" : "Rivers & Climate"],
      ["margins", bn ? "নারী, আদিবাসী ও প্রান্তিক" : "Women & Margins"]
    ];
    let activeCat = "all";
    const paint = () => {
      const list = activeCat === "all" ? events : events.filter((e) => e.cat === activeCat);
      const lessons = window.LESSONS || [];
      app.innerHTML = `
        <div class="wrap enc-wrap">
          <div class="sec-head" style="margin-top:6px;">
            <div>
              <span class="sec-kicker">${bn ? "৫০,০০০ খ্রিস্টপূর্ব – ২০২৬ খ্রিস্টাব্দ" : "50,000 BP – 2026 CE · Unified Spine"}</span>
              <h1>${bn ? "সমন্বিত ইতিহাস কালরেখা (" + events.length + "টি মাইলফলক)" : "Cross-Era Master Timeline (" + events.length + " Milestones)"}</h1>
              <p class="sec-sub">${bn ? "রাজনীতি, অর্থনীতি, সংস্কৃতি, নদী-জলবায়ু ও প্রান্তিক জনগোষ্ঠীর ইতিহাস পাশাপাশি দেখুন, প্রতিটি ধাপ সংশ্লিষ্ট অধ্যায়ের সাথে যুক্ত।" : "Filter across politics, economy, culture, rivers & climate, and women/marginalized history, every event links directly to its lesson module."}</p>
            </div>
            <a class="btn btn-sm btn-ghost" href="#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
          </div>
          <div class="theme-pills" role="tablist" style="margin-bottom:18px;">
            ${cats
              .map(
                ([id, label]) => `<button type="button" class="pill ${activeCat === id ? "active" : ""}" data-tlc="${id}">${esc(label)}</button>`
              )
              .join("")}
          </div>
          <p class="lib-count">${bn ? `${list.length}টি ঘটনা দেখানো হচ্ছে` : `Showing ${list.length} of ${events.length} milestones`}</p>
          <div class="tl-spine">
            ${list
              .map((ev) => {
                const mod = lessons.find((l) => l.num === ev.mod);
                const catLabel = (cats.find((c) => c[0] === ev.cat) || ["", ev.cat])[1];
                return `<article class="tl-row">
                  <div class="tl-date">${esc(ev.date)}</div>
                  <div class="tl-dot tl-cat-${esc(ev.cat)}" aria-hidden="true"></div>
                  <div class="tl-card">
                    <div class="tl-meta">
                      <span class="tl-badge tl-cat-${esc(ev.cat)}">${esc(catLabel)}</span>
                      ${mod ? `<a href="#/lesson/${esc(mod.slug)}">${bn ? `অধ্যায় ${esc(ev.mod)} →` : `Module ${esc(ev.mod)} →`}</a>` : ""}
                    </div>
                    <h3>${esc(t(ev.title))}</h3>
                    <p>${esc(t(ev.note))}</p>
                  </div>
                </article>`;
              })
              .join("")}
          </div>
          ${renderExploreStrip(state, esc, "./")}
        </div>`;
      app.querySelectorAll("[data-tlc]").forEach((b) =>
        b.addEventListener("click", () => {
          activeCat = b.dataset.tlc;
          paint();
        })
      );
    };
    paint();
  }

  function openShortcutsModal(state) {
    $("#kbModalBack")?.remove();
    const bn = state.lang === "bn";
    const back = document.createElement("div");
    back.id = "kbModalBack";
    back.className = "modal-back";
    back.setAttribute("role", "dialog");
    back.setAttribute("aria-modal", "true");
    back.innerHTML = `
      <div class="modal-card" style="max-width:460px;">
        <div class="g-pop-head">
          <h3 style="margin:0;">${bn ? "কীবোর্ড শর্টকাট" : "Keyboard Shortcuts"}</h3>
          <button type="button" class="g-pop-x" id="kbClose" aria-label="Close">×</button>
        </div>
        <div class="kb-grid">
          <kbd>Ctrl+K</kbd><span>${bn ? "বিশ্বব্যাপী অনুসন্ধান (Search)" : "Open Global Search"}</span>
          <kbd>/</kbd><span>${bn ? "দ্রুত অনুসন্ধান" : "Quick Search (outside inputs)"}</span>
          <kbd>?</kbd><span>${bn ? "এই শর্টকাট তালিকা" : "Show Keyboard Shortcuts"}</span>
          <kbd>Esc</kbd><span>${bn ? "যেকোনো পপআপ/মডাল বন্ধ করুন" : "Close any open modal / popover"}</span>
        </div>
      </div>`;
    document.body.appendChild(back);
    $("#kbClose", back).addEventListener("click", () => back.remove());
    back.addEventListener("click", (e) => {
      if (e.target === back) back.remove();
    });
  }

  function renderView(name, ctx) {
    lastCtx = ctx;
    const app = $("#app");
    if (!app) return;
    if (progBarEl) progBarEl.style.display = "none";
    closePopover();
    if (name === "sources") renderSources(app, ctx);
    else if (name === "themes") renderThemes(app, ctx);
    else if (name === "atlas") renderAtlas(app, ctx);
    else if (name === "people") renderPeople(app, ctx);
    else if (name === "glossary") renderGlossaryPage(app, ctx);
    else if (name === "timeline") renderTimeline(app, ctx);
  }

  function initGlobals(ctx) {
    lastCtx = ctx;
    ensureProgBar();

    // Register lightweight offline-first Service Worker when served via http(s)
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !/\.e2b\.app$/i.test(location.hostname)) {
      const swPath = ((document.body && document.body.dataset.prefix) || "./") + "sw.js";
      navigator.serviceWorker.register(swPath).catch(() => {});
    }

    // Keyboard shortcuts: Ctrl/Cmd+K or "/" opens search, "?" shows help, Esc closes overlays
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePopover();
        $("#globalSearchBack")?.remove();
        searchOpen = false;
        $("#citeModalBack")?.remove();
        $("#kbModalBack")?.remove();
        $("#mapLightbox")?.remove();
        lightboxOpen = false;
        return;
      }
      const inField = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch(lastCtx || ctx);
      } else if (e.key === "/" && !inField && !searchOpen) {
        e.preventDefault();
        openSearch(lastCtx || ctx);
      } else if (e.key === "?" && !inField) {
        e.preventDefault();
        openShortcutsModal((lastCtx || ctx).state);
      }
    });

    // Click outside closes glossary popover
    document.addEventListener("click", (e) => {
      if (activePopover && !activePopover.contains(e.target) && !e.target.closest(".g-term")) {
        closePopover();
      }
      // Delegated zoomable map lightbox
      const img = e.target.closest(".tile-map-frame img, .map-figure-frame img, .map-card-frame img");
      if (img) {
        e.preventDefault();
        openLightbox(img.getAttribute("src"), img.getAttribute("alt"));
      }
    });
  }

  window.FBC_EXT = { enhanceLesson, renderView, openSearch, initGlobals, renderExploreStrip };
})();
