# Bible Scroll

A calm, mobile-first PWA that replaces idle social-media scrolling with short, sourced lessons
about the Bible: why each book was written, what each chapter means in context, the history,
people and places behind it, and how the parts connect.

Open it and you're already on a card. Swipe up for the next one. Tap **자세히** for the full
background, key verses (shown from 개역한글 exactly), Tyndale study notes and related cards.
Tap **학습 완료** when an idea has sunk in. Save what you want to keep.

* Korean first (개역한글), English second. Interface, commentary and Bible translation are chosen separately.
* No account, no server, no tracking, no streaks. Works offline.
* Every card shows where it came from and whether a person has reviewed it.

> The app name lives in `src/config.ts` (and `index.html` `<title>`/apple title). Change it there.

---

## Contents

1. [Architecture](#architecture)
2. [Setup and local development](#setup)
3. [Pointing the importer at your Bible dataset](#dataset)
4. [Generating educational content](#generate)
5. [Reviewing and approving content](#review)
6. [Adding a new content category](#categories)
7. [Validation and tests](#tests)
8. [Deploying to GitHub Pages](#deploy)
9. [Installing on iPhone](#iphone)
10. [Updating the app](#update)
11. [Offline storage and backups](#storage)
12. [Licensing](#licensing)
13. [Known limitations](#limitations)

Design decisions, the data model, the feed algorithm and the dataset inspection report are in
**[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

<a id="architecture"></a>
## 1. Architecture

React 19 + TypeScript + Vite + Tailwind CSS 4, IndexedDB (`idb`) for personal data,
`vite-plugin-pwa` for the service worker and manifest, GitHub Actions → GitHub Pages.

```
src/
  schema/content.ts     content schema (zod) — the contract between pipeline and app
  lib/                  canon tables, scripture refs, display helpers, offline download
  data/api.ts           lazy, versioned static-data loader
  feed/recommend.ts     Discover ranking + Book Journey sequence (pure, unit-tested)
  storage/db.ts         IndexedDB: progress, bookmarks, settings, backup import/export
  state/app.tsx         app state, routing (hash), detail stack
  components/           Card, Feed, DetailSheet, Markup, VerseText, ListItem, Icons…
  pages/                Discover, Explore (+ Book page, type/tag lists), Journey, Learning, Saved, Settings
  i18n/strings.ts       UI strings (ko, en)
pipeline/
  cli/import-bible.ts   dataset → content/canon.json + public/data/bible/
  cli/import-sources.ts Tyndale + Korean intros → pipeline/.cache/
  cli/content.ts        extract · brief · ingest · validate · review · status · export
  lib/                  parsers, extractors, validation, export
  prompts/authoring-guide.md   rules every writer follows
content/
  entries/**            educational entries (source of truth, committed)
  canon.json, sources.json
public/data/            exported static data served to the app
tests/                  vitest unit tests
.github/workflows/      GitHub Pages deployment
```

<a id="setup"></a>
## 2. Setup and local development

Requires Node 22+. (On this Mac it lives in `~/.local/node`; add it to your shell once:
`echo 'export PATH="$HOME/.local/node/bin:$PATH"' >> ~/.zshrc`.)

```bash
npm install
npm run dev          # http://localhost:5173
```

Desktop testing: ↑/↓, j/k, Space, PageUp/PageDown move between cards; **Enter** opens details,
**Esc** closes them, **s** saves, **l** marks learned.

<a id="dataset"></a>
## 3. Pointing the importer at your Bible dataset

The importer reads (never writes) a folder containing `books.json`, `aligned.json` and `raw/tyndale/`.
By default that is `../bible/data`. To use another location:

```bash
cp .env.example .env.local      # git-ignored
# edit BIBLE_DATA_DIR=/absolute/path/to/bible/data
npm run import:bible            # → content/canon.json, public/data/bible/krv (+ nkjv, git-ignored)
npm run import:sources          # → pipeline/.cache (Tyndale notes, intros, profiles, themes)
```

<a id="generate"></a>
## 4. Generating educational content

All commands: `npm run content -- <command>`. Targets can be `GEN` (book overview + all chapters),
`GEN.3`, `GEN.1-11`, `book:GEN`, `chapter:GEN.3`, `person:david`, …

| Command | What it does |
|---|---|
| `status [targets]` | coverage by type, status, language and origin |
| `extract [targets] [--force]` | source-extract drafts from Tyndale for anything missing (never overwrites authored text) |
| `brief <targets> [--missing] [--force]` | writes a self-contained brief per target to `pipeline/briefs/` |
| `pending` | briefs that still have no authored entry — the resume list |
| `ingest [files]` | validates `pipeline/inbox/*.json`, stores them as `needs_review`, bumps the version |
| `validate` | schema, refs against real verse counts, relations, sources, editorial rules |
| `review <id> --status … --by …` | records a human review decision |
| `export [--statuses …]` | writes `public/data/` for the app (default: all statuses, each labelled in the UI) |

**Workflow (no paid API involved):**

```bash
npm run content -- brief RUT JON.1-4 --missing     # 1. briefs for what's not yet authored
# 2. a writer produces each JSON at the inbox path named in its brief.
#    With Claude Code: "Write the entries for the briefs in pipeline/briefs/ following
#    pipeline/prompts/authoring-guide.md, then run npm run content -- ingest"
npm run content -- ingest                          # 3. validate + store (needs_review)
npm run content -- pending                         # resume: what's still missing
npm run content -- export                          # 4. publish to the app's static data
```

Every step is idempotent: briefs aren't rewritten unless `--force`, extract skips existing entries,
ingest moves processed files to `pipeline/inbox/done/`. Briefs and the inbox are git-ignored because they
contain NKJV text.

Start small (a book or a few chapters), read the results in the app, then scale up. The writing rules —
source-only claims, cited locators, `basis` labels, disputed dates kept disputed, no paraphrased quotes —
are in [`pipeline/prompts/authoring-guide.md`](pipeline/prompts/authoring-guide.md). Edit that file to
change house style; every new brief embeds it.

<a id="review"></a>
## 5. Reviewing and approving content

Statuses: `draft` (extracts) → `needs_review` (written, unchecked) → `verified` (a person checked it
against its sources) → `published`.

1. Read the entry in the app (detail view shows sources, flags and status) or in `content/entries/…`.
2. Check the points listed in `review.notes` and anything flagged `needs_fact_check` / `disputed_topic`.
3. Edit the JSON directly if needed (bump `version`).
4. Record the decision:
   ```bash
   npm run content -- review chapter:RUT.1 --status verified --by "Your Name" --note "checked against Tyndale + KRV"
   ```
5. `npm run content -- export`. To show only reviewed content: `export --statuses verified,published`.

The schema refuses `verified`/`published` without a reviewer and date; ingest can never set them.

<a id="categories"></a>
## 6. Adding a new content category

1. Add the type to `CONTENT_TYPES` and its id prefix to `ENTITY_PREFIXES` / the id regex in
   `src/schema/content.ts`.
2. Map it in `pipeline/lib/entries.ts` (`TYPE_DIR`, `PREFIX_TYPE`) and give it a shard in
   `pipeline/lib/export.ts` (`SHARD_BY_TYPE`).
3. Add UI strings `type.<name>` in `src/i18n/strings.ts` and a colour in `TYPE_COLOR` (`CardView.tsx`).
4. Add it to the Explore topic grid (`src/pages/Explore.tsx`) if it should be browsable.
5. Optionally teach `extract`/`brief` about its sources. Explore only shows categories that have content.

For quizzes / spaced repetition later: `ProgressRecord` already stores `reviewCount`, `nextReviewAt`
and a `quiz[]` array.

<a id="tests"></a>
## 7. Validation and tests

```bash
npm run lint
npm run typecheck
npm test                       # refs, recommender, Tyndale parser, validation, backup, markup
npm run content -- validate
npm run build
npm run check                  # all of the above
```

<a id="deploy"></a>
## 8. Deploying to GitHub Pages

The site is served from `https://USERNAME.github.io/REPOSITORY/` and works under any repository name
(relative base path + hash routing). Your `username.github.io` repository is not touched.

1. Create an **empty** repository (e.g. `bible-scroll`) on GitHub.
2. `git remote add origin git@github.com:USERNAME/bible-scroll.git && git push -u origin main`
3. Repository → Settings → Pages → *Source: GitHub Actions*.
4. Every push to `main` runs lint, typecheck, tests, content validation and a `PUBLIC_BUILD=1` build, then deploys.

**What gets published:** app code, KRV (public domain), Tyndale-derived content (CC BY-SA, attributed),
your authored entries. **What never does:** NKJV (`public/data/bible/nkjv/` is git-ignored, stripped by
`PUBLIC_BUILD`, and CI fails if it is ever committed), `.env*`, `pipeline/.cache`, briefs and inbox.
Note that a GitHub Pages site is publicly reachable even if the repository is private.

Check a production build locally under a sub-path: `npm run build && npx vite preview --base /bible-scroll/`.

<a id="iphone"></a>
## 9. Installing on iPhone

Open the site in **Safari** → Share → **홈 화면에 추가 (Add to Home Screen)**. It then opens full-screen
without Safari's toolbars, respects the notch/home-indicator safe areas, and keeps working offline.
In Settings → 오프라인 tap **전체 내려받기** once on Wi-Fi to cache everything (~30 MB).

<a id="update"></a>
## 10. Updating the app

* **Content:** run the pipeline, `npm run content -- export`, commit, push. The new `contentVersion`
  changes every data URL, so devices fetch the new files; old ones expire from the cache.
* **Code:** push to `main`. Open apps notice the new service worker and show **업데이트**; tapping it
  reloads into the new version. Learning data is never touched by updates.

<a id="storage"></a>
## 11. Offline storage and backups

* Personal data (progress, learned cards, bookmarks, feed position, journeys, settings) lives in
  **IndexedDB in this browser on this device**. There is no server, so **devices don't sync**; the
  home-screen app and Safari tabs on the same iPhone also have separate storage.
* Content is cached by the service worker as you browse, or all at once via Settings → 오프라인.
* **Back up / move:** Settings → 학습 기록 → *백업 내보내기* saves a JSON file; *백업 가져오기* merges it
  on another device (keeps the richer record per card; bookmarks are unioned).
* iOS may evict website data after long disuse unless the app is on the home screen; export a backup now and then.

<a id="licensing"></a>
## 12. Licensing

* **KRV (개역한글)** — public domain in Korea; text from getbible.net via the dataset project.
* **NKJV** — © 1982 Thomas Nelson. Used locally for personal study only; never committed or deployed.
* **Tyndale Open Study Notes** — © 2022 Tyndale House Publishers, CC BY-SA 4.0. "Adapted from Tyndale
  Open Study Notes. The original work by Tyndale House Publishers is available for free at
  http://www.tyndaleopenresources.com." Changes: markup cleanup, one typo fix, Korean translation of
  the 66 intro summaries, extraction into cards. Derived content is therefore also CC BY-SA 4.0.
* Authored entries are written for this project from the sources they cite.
* App code: choose a licence before publishing (none is set yet).

<a id="limitations"></a>
## 13. Known limitations

* **Coverage:** 17 entries are authored (ko + en); everything else is a Tyndale extract in English
  (chapters, people, themes) or Tyndale's book summary with a Korean translation. The Korean experience
  is therefore thin outside Genesis 1–3, Ruth, Jonah, Daniel 1 and Mark 1–2 until more is generated.
* **Nothing is human-verified yet.** All authored entries are `needs_review`, with their open
  fact-check points in `review.notes`.
* Tyndale is one (evangelical) perspective; broader scholarly views appear only where authored entries add them.
* No images or maps yet; the app is designed to work without them.
* Places have no coordinates yet (none are asserted rather than risk inventing them).
* The dataset's KRV uses 침례 where printed 개역한글 has 세례; check before relying on it.
* `index.json` is ~570 KB uncompressed; fine now, but split it if the content grows a lot.
* Book Journey shows a book's chapters even if they are still English extracts.
