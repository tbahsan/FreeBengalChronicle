/* =====================================================================
   Free Bengal Chronicle: Evidence & Myth-Check Bank UI (v3.1)
   Renders 258 verified inquiries (240 + 18), 3 key Dec-2026 tables,
   and 7 archival scan plates with zoomable lightbox support.
   Zero external dependencies, zero literal doc tags, zero em-dashes.
   ===================================================================== */

(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let tab = "qa"; // "qa" | "tables" | "scans"
  let cat = "all";
  let query = "";
  let page = 1;

  function pagerHTML(cur, total, bn) {
    if (total <= 1) return "";
    const nums = [];
    for (let i = 1; i <= total; i++) {
      if (i === 1 || i === total || Math.abs(i - cur) <= 1) nums.push(i);
      else if (nums[nums.length - 1] !== "...") nums.push("...");
    }
    return `<div class="pager" role="navigation" aria-label="${bn ? "পৃষ্ঠা পরিবর্তন" : "Pagination"}">
      <button type="button" class="pager-btn" data-ipg="${cur - 1}" ${cur <= 1 ? "disabled" : ""}>${bn ? "← পূর্ববর্তী" : "← Prev"}</button>
      <div class="pager-nums">
        ${nums.map((n) => n === "..." ? `<span class="pager-gap">...</span>` : `<button type="button" class="pager-num ${n === cur ? "active" : ""}" data-ipg="${n}" ${n === cur ? 'aria-current="page"' : ""}>${n}</button>`).join("")}
      </div>
      <button type="button" class="pager-btn" data-ipg="${cur + 1}" ${cur >= total ? "disabled" : ""}>${bn ? "পরবর্তী →" : "Next →"}</button>
    </div>`;
  }

  function renderInquiries(app, { prefix, state }) {
    const db = window.INQUIRIES_DB;
    const enMap = window.INQUIRIES_EN || {};
    if (!db) {
      app.innerHTML = `<div class="wrap enc-wrap"><p>Inquiry database not loaded.</p></div>`;
      return;
    }
    const bn = state.lang === "bn";
    const p = prefix || "./";
    const catMap = Object.fromEntries(db.categories.map((c) => [c.id, bn ? c.bn : c.en]));
    const exploreHTML =
      window.FBC_EXT && window.FBC_EXT.renderExploreStrip
        ? window.FBC_EXT.renderExploreStrip(state, esc, p)
        : "";

    const paint = () => {
      app.innerHTML = `
        <div class="wrap enc-wrap">
          <div class="sec-head" style="margin-top:6px;">
            <div>
              <span class="sec-kicker">${bn ? "গবেষণা ডসিয়ার · যাচাই: ১৬ ডিসেম্বর ২০২৬" : "Research Dossier · Verified 16 Dec 2026"}</span>
              <h1>${bn ? "প্রশ্নোত্তর ও প্রমাণ কোষ (২৫৮টি যাচাইকৃত প্রশ্ন)" : "Fact-Check & Evidence Bank (258 Inquiries)"}</h1>
              <p class="sec-sub">${bn
                ? "‘বাংলা ও বাংলাদেশ গবেষণা’ সংকলনের ২৪০টি প্রশ্ন এবং এক হাজার বছরের অতিরিক্ত ১৮টি প্রশ্ন: প্রতিটির সাথে সংক্ষিপ্ত উত্তর, পক্ষে ও বিপরীত প্রমাণ, মূল উৎস এবং যা এখনো অনিশ্চিত তা স্পষ্টভাবে যুক্ত।"
                : "240 cross-checked inquiries plus 18 thousand-year history questions from the Bangla-Bangladesh Research Dossier: each paired with counter-evidence, primary URLs, and explicit uncertainty notes."}</p>
            </div>
            <a class="btn btn-sm btn-ghost" href="${p}index.html#/">${bn ? "← হোমে ফিরুন" : "← Back Home"}</a>
          </div>

          ${!bn ? `<div class="bn-archive-note">Bilingual edition: All 258 inquiry questions and short answers are translated into English. Expanding a card reveals the original Bangla pro/con evidence excerpts and uncertainty notes alongside clickable source links.</div>` : ""}

          <div class="ref-tabs" role="tablist" aria-label="${bn ? "বিভাগ নির্বাচন" : "Evidence bank tabs"}">
            <button type="button" role="tab" aria-selected="${tab === "qa"}" class="ref-tab ${tab === "qa" ? "active" : ""}" data-itab="qa">${bn ? "২৫৮ প্রশ্নোত্তর" : "258 Q&A Bank"}</button>
            <button type="button" role="tab" aria-selected="${tab === "tables"}" class="ref-tab ${tab === "tables" ? "active" : ""}" data-itab="tables">${bn ? "যাচাইকৃত সারণি (৩)" : "Verified Data Tables (3)"}</button>
            <button type="button" role="tab" aria-selected="${tab === "scans"}" class="ref-tab ${tab === "scans" ? "active" : ""}" data-itab="scans">${bn ? "প্রামাণ্য স্ক্যান প্লেট (৭)" : "Archival Scan Plates (7)"}</button>
          </div>

          <div id="inqBody"></div>
          ${exploreHTML}
        </div>`;

      app.querySelectorAll("[data-itab]").forEach((b) =>
        b.addEventListener("click", () => {
          tab = b.dataset.itab;
          paint();
        })
      );

      const body = $("#inqBody");

      if (tab === "tables") {
        body.innerHTML = `<div class="inq-tables">
          ${db.keyTables
            .map(
              (tb) => `<section class="inq-table-card">
                <h2>${esc(bn ? tb.title.bn : tb.title.en)}</h2>
                <p class="inq-table-sub">${esc(bn ? tb.sub.bn : tb.sub.en)}</p>
                <div class="table-scroll">
                  <table class="cmp-table">
                    <thead><tr>${(bn ? tb.headers.bn : tb.headers.en).map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
                    <tbody>${(Array.isArray(tb.rows) ? tb.rows : (bn ? tb.rows.bn : tb.rows.en)).map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
                  </table>
                </div>
                <div class="v-caveat" style="margin-top:12px;">${esc(bn ? tb.note.bn : tb.note.en)}</div>
                <div class="ps-foot"><a href="${esc(tb.url)}" target="_blank" rel="noopener">${bn ? "মূল / যাচাইকৃত উৎস ↗" : "Primary / Verified Source ↗"}</a></div>
              </section>`
            )
            .join("")}
        </div>`;
        return;
      }

      if (tab === "scans") {
        body.innerHTML = `
          <p class="sec-sub" style="margin:0 0 16px;">${bn
            ? "যেকোনো পাতায় ক্লিক করে জুম করে পড়ুন। প্রতিটি স্ক্যানের নিচে সংস্করণ-সংক্রান্ত সতর্কতা (বিশেষ করে ১৯৮২ মূল মুদ্রণ বনাম ২০০৪ পুনর্মুদ্রণ) উল্লেখ করা হয়েছে।"
            : "Click any plate to inspect it in the zoomable lightbox. Edition notes explicitly distinguish the March 2004 Dolilpotro reprint from the 1982 first edition."}</p>
          <div class="map-grid">
            ${db.scans
              .map(
                (sc) => `<article class="map-card">
                  <div class="map-card-frame">
                    <img src="${p}${esc(sc.file)}" alt="${esc(bn ? sc.title.bn : sc.title.en)}" loading="lazy" />
                  </div>
                  <div class="mc-body">
                    <div class="mod-period">${esc(bn ? sc.tag.bn : sc.tag.en)} · ${sc.kb} KB</div>
                    <h4>${esc(bn ? sc.title.bn : sc.title.en)}</h4>
                    <p>${esc(bn ? sc.note.bn : sc.note.en)}</p>
                    <div style="margin-top:8px;font-size:12px;"><a href="${esc(sc.sourceUrl)}" target="_blank" rel="noopener">${bn ? "মূল আর্কাইভ ↗" : "Source Archive ↗"}</a></div>
                  </div>
                </article>`
              )
              .join("")}
          </div>`;
        return;
      }

      // Default tab: Paginated 258 Q&A Bank
      body.innerHTML = `
        <div class="theme-pills" style="margin-bottom:14px;">
          ${db.categories
            .map((c) => `<button type="button" class="pill ${cat === c.id ? "active" : ""}" data-icat="${esc(c.id)}">${esc(bn ? c.bn : c.en)}</button>`)
            .join("")}
        </div>
        <div class="filter-bar">
          <input type="search" id="inqSearch" value="${esc(query)}" placeholder="${bn ? "খুঁজুন: মসলিন, বোল্টস, আদিবাসী, ১৯৭১, রোহিঙ্গা, গঙ্গা, শুমারি, আসক..." : "Search EN or BN: muslin, 1971, Rohingya, Ganges, ICJ, Plassey, মসলিন..."}" />
        </div>
        <div class="pager-meta-row">
          <p class="lib-count" id="inqCount" style="margin:0;"></p>
          <div id="inqTopPager"></div>
        </div>
        <div class="inq-list" id="inqList"></div>
        <div id="inqBotPager" style="margin-top:18px;"></div>`;

      const paintList = () => {
        const q = query.trim().toLowerCase();
        const filtered = db.items.filter((it) => {
          if (cat !== "all" && it.cat !== cat) return false;
          if (!q) return true;
          const tr = enMap[it.id] || {};
          return `${it.id} ${it.q} ${it.answer} ${it.evidence} ${it.uncertainty} ${tr.q || ""} ${tr.a || ""} ${tr.e || ""}`.toLowerCase().includes(q);
        });
        const PER = 10;
        const totalPages = Math.max(1, Math.ceil(filtered.length / PER));
        if (page > totalPages) page = totalPages;
        const start = (page - 1) * PER;
        const slice = filtered.slice(start, start + PER);

        $("#inqCount").textContent = filtered.length
          ? (bn
              ? `মোট ${filtered.length}টি প্রশ্নের মধ্যে ${start + 1} থেকে ${Math.min(start + PER, filtered.length)} দেখানো হচ্ছে (পৃষ্ঠা ${page}/${totalPages})`
              : `Showing ${start + 1} to ${Math.min(start + PER, filtered.length)} of ${filtered.length} inquiries (Page ${page} of ${totalPages})`)
          : (bn ? "কোনো প্রশ্ন পাওয়া যায়নি।" : "No matching inquiries found.");

        const pg = pagerHTML(page, totalPages, bn);
        $("#inqTopPager").innerHTML = pg;
        $("#inqBotPager").innerHTML = pg;

        $("#inqList").innerHTML = slice.length
          ? slice
              .map((it) => {
                const tr = enMap[it.id];
                const qText = !bn && tr && tr.q ? tr.q : it.q;
                const aText = !bn && tr && tr.a ? tr.a : it.answer;
                const evText = !bn && tr && tr.e ? tr.e : it.evidence;
                const evIsBn = !bn && !(tr && tr.e) && !!it.evidence;
                const uncIsBn = !bn && !!it.uncertainty;
                return `<article class="inq-card">
                  <div class="ps-meta">
                    <span class="badge badge-live">${esc(it.id)}</span>
                    <span>${esc(catMap[it.cat] || it.cat)}</span>
                    ${!bn && (evIsBn || uncIsBn) ? `<span class="inq-lang-tag">EN Summary · BN Deep Notes</span>` : ""}
                  </div>
                  <h3>${esc(qText)}</h3>
                  <div class="inq-ans">
                    <small>${bn ? "সংক্ষিপ্ত উত্তর" : "Short Answer"}</small>
                    <p>${esc(aText)}</p>
                  </div>
                  ${
                    it.evidence || it.uncertainty || (it.sources || []).length
                      ? `<details class="inq-details">
                          <summary>${bn ? "পক্ষে ও বিপরীত প্রমাণ, উৎস ও অনিশ্চয়তা দেখুন" : "View Evidence, Counter-Evidence, Sources & Limits" + (evIsBn || uncIsBn ? " (BN Dossier Notes)" : "")}</summary>
                          <div class="inq-details-body">
                            ${evText ? `<div class="inq-ev"><strong>${bn ? "পক্ষে ও বিপরীত প্রমাণ:" : (evIsBn ? "Evidence & Counter-Evidence (Original Bangla):" : "Evidence & Counter-Evidence:")}</strong><p>${esc(evText)}</p></div>` : ""}
                            ${it.uncertainty ? `<div class="v-caveat"><strong>${bn ? "অনিশ্চিত / যাচাই বাকি:" : "Uncertainty / Still Open (Original Bangla):"}</strong> ${esc(it.uncertainty)}</div>` : ""}
                            ${
                              (it.sources || []).length
                                ? `<div class="inq-srcs"><strong>${bn ? "উৎসসমূহ:" : "Sources:"}</strong><ul>${it.sources
                                    .map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)} ↗</a></li>`)
                                    .join("")}</ul></div>`
                                : ""
                            }
                          </div>
                        </details>`
                      : ""
                  }
                </article>`;
              })
              .join("")
          : `<div class="empty-note">${bn ? "এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।" : "No inquiries match this filter."}</div>`;

        body.querySelectorAll("[data-ipg]").forEach((btn) =>
          btn.addEventListener("click", () => {
            const next = Number(btn.dataset.ipg);
            if (next < 1 || next > totalPages || next === page) return;
            page = next;
            paintList();
            $("#inqCount").scrollIntoView({ behavior: "smooth", block: "start" });
          })
        );
      };

      body.querySelectorAll("[data-icat]").forEach((btn) =>
        btn.addEventListener("click", () => {
          cat = btn.dataset.icat;
          page = 1;
          body.querySelectorAll("[data-icat]").forEach((x) => x.classList.toggle("active", x === btn));
          paintList();
        })
      );
      $("#inqSearch").addEventListener("input", (e) => {
        query = e.target.value;
        page = 1;
        paintList();
      });
      paintList();
    };

    paint();
  }

  window.FBC_INQ = { renderInquiries };
})();
