# Contributing to Free Bengal Chronicle · মুক্ত বাংলার ইতিবৃত্ত

We welcome educators, historians, students, translators, and careful curious readers.

## Our Editorial Standard

1. **Separate evidence from claim.** Clearly label whether a statement rests on *primary inscriptions/ledgers*, *archaeology*, *peer-reviewed genetics*, *foreign travel accounts*, or *secondary scholarly debate*.
2. **No forced "both-sidesing" on settled facts — full transparency on contested ones.** Add inline viewpoint cards **only** when primary accounts or serious scholars genuinely diverge.
3. **Never treat ANY single authority as a neutral "gold standard" — including modern Western or elite academics.** Always interrogate *who* created the archive, *what language/currency* it measures in, *who* funded its preservation, and what non-European, vernacular Bangla (*punthi*, *Mangalkavya*), oral, or archaeological evidence may be missing or sidelined. Apply that same skepticism to unverified popular claims too!
4. **Prefer open-access & peer-reviewed citations.** Do not cite unverified commercial ancestry blogs or social-media memes as primary evidence.
5. **Never treat biology as religion, caste, or nationalism.**
6. **Respect both languages.** Whenever possible, provide clear standard **English** and natural, idiomatic **বাংলা** (Bangla).

## How to Add or Edit a Lesson

- Core lessons live in `data/lessons.js` (each entry holds `curious`, `deepdive`, and `scholarly` prose in both `en` and `bn`, plus `conflicts`, `dailyLife`, `primaryVoice`, `quiz`, and `readings`).
- After editing `data/lessons.js`, run:
  ```bash
  node scripts/build.mjs
  ```
  This regenerates `lessons/*.html` and `sitemap.xml` cleanly.
- Verify no JS syntax errors before opening a PR:
  ```bash
  node --check data/site.js && node --check data/lessons.js && node --check assets/app.js
  ```

## Quick Contribution via Issues

Don't know Git? Use our GitHub Issue templates (**Issues → New Issue**):
- **Suggest a Missing Perspective / Conflicting Evidence**
- **Report a Factual Error or Add a Primary Source**
- **Improve Bangla (বাংলা) or English Translation**
