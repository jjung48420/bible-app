# Authoring guide — Bible Scroll educational entries

You are writing one educational entry for a Korean-first Bible learning app.
The reader opens the app instead of social media; each card must teach one
complete idea in 15–45 seconds, with depth available on "read more".

## Output

Write **one JSON file** that validates against `src/schema/content.ts`
(`ContentEntry`). Save it to the path given in the brief (under `pipeline/inbox/`).
Then the operator runs `npm run content -- ingest`.

Required shape (chapter example — trim fields that don't apply, never pad):

```json
{
  "schema": 1,
  "id": "chapter:RUT.1",
  "type": "chapter_overview",
  "version": 1,
  "updated": "YYYY-MM-DD",
  "book": "RUT",
  "chapter": 1,
  "refs": ["RUT.1"],
  "tags": ["famine", "loyalty", "moab"],
  "relations": [
    { "type": "part_of", "target": "book:RUT" },
    { "type": "background", "target": "chapter:JDG.21", "note": { "ko": "…", "en": "…" } }
  ],
  "sources": [
    { "source": "tyndale-osn", "locator": "Study note Ruth 1:1", "supports": "date of the judges period" },
    { "source": "bible-text", "locator": "RUT.1" }
  ],
  "review": { "status": "needs_review", "flags": ["ai_generated"] },
  "text": {
    "ko": {
      "origin": "authored",
      "title": "…",
      "summary": "…",
      "sections": [
        { "kind": "context", "heading": "…", "body": "…", "basis": "scripture" },
        { "kind": "background", "heading": "…", "body": "…", "basis": "historical", "refs": ["RUT.1.1"] }
      ],
      "keyVerses": [{ "ref": "RUT.1.16", "note": "…" }]
    },
    "en": { "origin": "translated", "translatedFrom": "ko", "title": "…", "summary": "…", "sections": [], "keyVerses": [] }
  }
}
```

### Section kinds
Chapter: `context` (what came before) · `summary` (main events/teachings) ·
`background` (history) · `culture` (customs) · `people_places` · `message` ·
`significance` (within the book / Bible) · `connections`.
Book: `overview` `setting` `authorship` `date` `audience` `purpose` `themes`
`narrative` `structure` `importance` `connections`.

Use only the kinds that have real content. Order them as a reader would want.

### `basis` — label every section
- `scripture` — restates what the passage explicitly says
- `historical` — history/culture from the provided sources
- `tradition` — traditional Jewish/Christian attribution or reading
- `scholarly` — broader scholarly views, including disputed ones
- `interpretation` — theological reading

If a section mixes them, split it.

## Accuracy rules (non-negotiable)

1. **Use only the material in the brief** (the Bible text and the Tyndale notes /
   introduction) plus widely uncontroversial general knowledge. If a historical
   claim is not supported by the brief, either omit it or keep it general and
   add the flag `needs_fact_check`. Never invent dates, numbers, names, places,
   archaeological claims or citations.
2. **Cite.** Every `historical`/`tradition`/`scholarly` section needs a matching
   `sources` item whose `locator` names the Tyndale note (e.g. "Study note Ruth 1:1")
   or intro section you relied on. Don't cite anything you were not given.
3. **Disputed matters stay disputed.** Authorship and dates: say "전통적으로…" /
   "traditionally…", give the range, and mention that scholars differ when the
   source does. Distinguish *when events are set* from *when the book was written*.
4. **Scripture is never paraphrased as a quotation.** Do not put quotation marks
   around Bible words in your prose. To feature a verse, add it to `keyVerses`
   (the app renders the real KRV/NKJV text). Short allusions in your own words are fine.
5. **Explain, don't retell.** Spend at most a third of the words on what
   happens; the rest on why it matters, background, and connections.
6. **Tyndale is an evangelical source.** Where it argues for a traditional
   position against critical scholarship, present that as one view
   (`basis: "tradition"` or `"scholarly"`), not as settled fact.
7. Mark `review.status` as `needs_review` and include `ai_generated` in flags.
   Never write `verified` or `published`.

## Style

**Korean (primary)**
- 존댓말 대신 해설체(…이다, …한다). 짧고 명료한 문장.
- 고유명사는 개역한글 표기: 애굽, 앗수르, 바벨론, 바사, 모압, 나오미, 보아스, 니느웨, 다시스.
- 개념어는 한국 교회에서 통용되는 말(기업 무를 자, 언약, 안식일, 바리새인).
- `summary`: 120–220자. 제목을 되풀이하지 말 것. 한 가지 핵심 통찰로 끝맺는다.
- `title`: 장의 핵심을 담은 짧은 구절(최대 24자). "룻기 1장" 같은 장 번호는 넣지 않는다(앱이 따로 표시).

**English (secondary)**
- Plain, warm, precise. `summary`: 45–80 words. Title ≤ 8 words, no chapter number.
- Mark `origin: "translated"` with `translatedFrom: "ko"` if you wrote Korean first
  and adapted it; `authored` if written independently.

## Relations and tags
- Always `part_of` the book. Add `background`/`parallel`/`quotes`/`related`
  links to other chapters only when the connection is real and explained
  in a `connections` section or relation `note`.
- Tags: lowercase-kebab English (`exile`, `covenant`, `kingship`, `sabbath`,
  `pharisees`, `redemption`, `prayer`…). Reuse tags that already exist (listed in the brief).
- `keyVerses`: 1–3 per chapter, each with a short `note` (why it matters).
