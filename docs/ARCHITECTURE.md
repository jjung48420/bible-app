# Architecture and decisions

## 1. What was found (dataset inspection, 2026-12-21)

The Bible data lives in the sibling project `../bible` (a KRV·NKJV parallel-Bible PDF generator).
It is treated as **read-only input**; nothing in it is modified.

| Data | Location | Format | Licence / redistribution |
|---|---|---|---|
| KRV 개역한글, 66 books, 31,069 verse rows | `data/aligned.json` (also `data/raw/krv/*.json` from getbible.net) | JSON, verse-aligned with NKJV | Public domain in Korea (copyright expired 2011) → **bundled and deployed** |
| NKJV, 66 books | `data/aligned.json`, `data/raw/nkjv/` (api.bible) | JSON | © Thomas Nelson, all rights reserved → **local personal use only**: written to git-ignored `public/data/bible/nkjv/`, stripped from public builds |
| Book metadata (ko/en names, chapter counts) | `data/books.json` | JSON | facts, fine |
| Tyndale Open Study Notes 1.25 | `data/raw/tyndale/tyndale_open-studynotes.zip` | XML: 16,923 verse notes, 66 book intros + summaries, 124 profiles, 299 theme articles | CC BY-SA 4.0 → redistributable with attribution; changes must be noted |
| Korean translation of the 66 intro summaries | `src/intros-ko.js` of the dataset project | JS module | Derivative of Tyndale (CC BY-SA); translated in that project, not by Tyndale |

Data-quality notes inherited from the dataset project (see its README): 31 chapters have
KRV/NKJV versification differences, resolved in `aligned.json`; getbible's 14 editorial placeholders
("상동", "(없음)") are removed. The dataset's KRV text uses **침례** where printed 개역한글 has **세례**
(noticed while authoring Mark 1) — worth confirming against a printed KRV.

Tyndale numbers a few verses differently from KRV/NKJV (e.g. Rev 12:18); the extractor clamps refs
to the dataset's versification.

**Perspective:** Tyndale notes come from an evangelical study Bible. They usually favour traditional
authorship and early dates. Authored entries present those as one view (`basis: "tradition"`),
and the licence/perspective is shown in Settings → Sources.

## 2. Shape of the system

```
 ../bible/data (read-only)          pipeline/ (Node, run on the Mac)              public/data/ (static, versioned)        src/ (React PWA)
 ─────────────────────────          ───────────────────────────────              ────────────────────────────────        ───────────────
 aligned.json, books.json ──► import:bible ──► content/canon.json  ─────────►  canon.json                               feed / explore /
                                           └─► bible/krv/*.json (public)                                                 journey / detail
                                           └─► bible/nkjv/*.json (git-ignored)                                           ▲
 tyndale zip, intros-ko.js ──► import:sources ──► pipeline/.cache/ (git-ignored)                                          │ fetch on demand,
                                                    │                                                                     │ cached by the
                     content extract ◄──────────────┘                                                                     │ service worker
                     content brief ──► pipeline/briefs/*.md ──► writer (person / Claude Code) ──► pipeline/inbox/*.json   │
                     content ingest ──► content/entries/**/*.json  (source of truth, committed, reviewed)                 │
                     content validate                                                                                     │
                     content export ──────────────────────────────►  manifest.json, index.json, cards/, entries/, notes/ ┘
```

* No backend, no database server, no runtime LLM calls. GitHub Pages serves static files.
* The Mac is only the data-processing machine; the deployed site depends on nothing there.

## 3. Content model (`src/schema/content.ts`)

One **entry** per educational item, stored as one JSON file in `content/entries/<type>/…`.

| Field | Purpose |
|---|---|
| `id` | stable entity id: `book:RUT`, `chapter:RUT.1`, `history:babylonian-exile`, `person:david`, `place:corinth`, `concept:pharisees` |
| `type` | `book_overview` · `chapter_overview` · `historical_context` · `character` · `location` · `concept` |
| `version`, `updated` | bumped on every material change (ingest does it) |
| `book`, `chapter`, `refs` | scripture anchoring (`GEN.1.1-2.3` style refs, validated against the dataset's verse counts) |
| `tags` | unlimited topic tags |
| `relations[]` | typed links (`part_of`, `background`, `parallel`, `quotes`, `fulfills`, `mentions`, `related`, …) with optional ko/en notes — unlimited |
| `sources[]` | `{source, locator, supports}` referencing `content/sources.json` |
| `review` | `status` (`draft` → `needs_review` → `verified` → `published`), `flags` (`ai_generated`, `needs_fact_check`, `disputed_topic`, …), reviewer + date |
| `text.ko`, `text.en` | per-language `title`, `summary` (the card), `facts[]`, `sections[]`, `keyVerses[]`, and `origin` |

Design choices that serve the accuracy requirements:

* **`origin`** per language tells the reader what they are looking at: `source_extract` (verbatim
  source), `source_translation`, `authored`, `translated`.
* **`basis`** on every section and fact: `scripture` / `historical` / `tradition` / `scholarly` /
  `interpretation`. The UI shows it as a chip, separating what the text says from inference and theology.
* **`facts`** distinguish `period` (when events are set) from `date` (composition), and carry `disputed`.
* **Scripture is never stored in commentary.** `keyVerses` hold references only; the app renders the
  verse text from the translation files, so quotations are always exact.
* `verified`/`published` require `reviewedBy` + `reviewedAt` (schema-enforced). Ingest always stores
  new writing as `needs_review`, so nothing AI-written can become "verified" by accident.

User data (IndexedDB, `src/storage/db.ts`) is separate: `progress` (seen counts, `learnedAt`,
`reviewCount`, `nextReviewAt`, `quiz[]` reserved for future quizzes), `bookmarks` (with a title
snapshot for search), and `kv` (settings, feed state, journey positions).

## 4. Static data layout and loading

```
public/data/
  manifest.json          contentVersion (hash), counts, public translations       — fetched with no-cache
  index.json             slim per-item metadata (type, book, tags, langs, status, related ids) ~570 KB raw / small gzipped
  canon.json             66 books, names, verse counts
  cards/<BOOK>.json      card text for a book's overview + chapters; cards/{people,history,places,concepts}.json
  entries/<id>.json      full entry for the detail view
  notes/<BOOK>/<c>.json  Tyndale verse notes per chapter
  bible/krv/<BOOK>.json  KRV text per book (bible/nkjv/ only in local builds)
  sources.json
```

At startup the app loads only `manifest`, `index` and `canon`. Card text is fetched per book shard as
the feed approaches it; entries, notes and Bible text load when a card or detail view needs them.
Every URL except the manifest carries `?v=<contentVersion>`; the service worker caches those
CacheFirst, so publishing new content simply produces new URLs.

## 5. Discover feed (`src/feed/recommend.ts`)

Local and explainable — each card carries the reason that ranked it (shown top-right):

* **+4 unseen**, **+2** if in the reader's language, **+2.5** for authored text (quality first),
  **+2 related** to saved or recently learned items, **+≤3 interest** (explicit interests and tags of saved items).
* **Learned items disappear** until due for a revisit (3 → 10 → 30 → 90 days), then return as "다시 보기".
* **Seen-but-not-learned** items are pushed down for a few days.
* **Diversity:** penalties for the same book/type as the last few cards; within a batch, no book three
  times in a row; nothing from the last 60 cards repeats; 15% exploration picks.
* A chapter is slightly deprioritised until its book overview has been seen.

Viewing ≠ learning: a card counts as *seen* after 1.5 s on screen; *learned* only by tapping
"학습 완료". The feed list and position are persisted, so reopening the app continues where you were.

## 6. PWA, routing, deployment

* Vite `base: './'` + hash routing → the same build works at `/<repo>/`, at a domain root, or locally,
  and GitHub Pages never needs a 404 fallback.
* `vite-plugin-pwa` (Workbox): precache the app shell; runtime caches `bs-meta` (NetworkFirst),
  `bs-data` (CacheFirst), `bs-fonts`. Updates wait for the user to tap "업데이트".
* Settings → Offline downloads every content URL into `bs-data`, skipping what is cached, so an
  interrupted download resumes. `navigator.storage.persist()` is requested.
* `PUBLIC_BUILD=1` (set in CI) deletes `data/bible/nkjv` from `dist/`; CI also fails if NKJV files are tracked.

## 7. Prototype scope delivered

* 1,679 entries: 66 book overviews (Tyndale summary + Korean translation), 1,189 chapter extracts,
  423 people/history/place/concept extracts — all `draft`.
* 17 authored ko+en entries (`needs_review`): Ruth (book + 1–4), Jonah (book + 1–4), Genesis 1–3,
  Daniel 1, Mark 1–2, and the Babylonian exile. Each lists its fact-check points in `review.notes`.

## Language

`settings.lang` (ko or en) is the only language choice. The interface, commentary and Bible text all
follow it. `available(id)` in `src/state/app.tsx` decides whether content exists in that language;
feeds, journeys, lists, chapter grids and links skip anything that does not. Saved cards are the one
exception: they always stay visible, marked `EN` if they exist only in English. In Korean, readers can
opt in to English-only content (`includeOtherLang`, off by default). If a build has no Bible text for
the language (NKJV is never published), only the verse reference is shown.
