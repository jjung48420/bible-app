/**
 * Import the local Bible dataset (read-only) into normalized static files.
 *
 *   input   $BIBLE_DATA_DIR/books.json, aligned.json   (never modified)
 *   output  content/canon.json                         book metadata + verse counts (committed)
 *           public/data/bible/krv/<BOOK>.json          KRV text, public domain (committed)
 *           public/data/bible/nkjv/<BOOK>.json         NKJV text, personal use (git-ignored)
 *           public/data/bible/private.json             lists private translations (git-ignored)
 *
 * aligned.json already resolves the dataset's verse-numbering exceptions and
 * drops getbible's 14 editorial placeholders, so each translation keeps its
 * own verse labels (e.g. KRV "14-15" vs NKJV "14" in 3 John).
 */
import path from 'node:path';
import { CANON, CANON_BY_ID } from '../../src/lib/canon';
import type { BibleBookText, BookMeta } from '../../src/schema/content';
import { CANON_FILE, DATA_DIR, PUBLIC_DATA, TRANSLATIONS, requireDataset } from '../lib/paths';
import { readJson, writeJson } from '../lib/io';

interface SrcBook { num: number; id: string; ko: string; en: string; enAbbr: string; chapters: number; testament: 'OT' | 'NT' }
interface AlignedRow { n: number; ko: string | null; en: string | null; koLabel: string | null; enLabel: string | null }
interface AlignedBook { id: string; chapters: { c: number; rows: AlignedRow[] }[] }

requireDataset();
const books = readJson<SrcBook[]>(path.join(DATA_DIR, 'books.json'));
const aligned = readJson<AlignedBook[]>(path.join(DATA_DIR, 'aligned.json'));

if (books.length !== 66 || aligned.length !== 66) throw new Error('expected 66 books');

const canon: (BookMeta & { verses: number[] })[] = [];
const totals = { krv: 0, nkjv: 0, chapters: 0 };
let changed = 0;

for (let i = 0; i < 66; i++) {
  const b = books[i];
  const a = aligned[i];
  const c = CANON[i];
  if (b.id !== c.id || a.id !== c.id) throw new Error(`book order mismatch at ${i}: ${b.id}/${a.id}/${c.id}`);
  if (a.chapters.length !== b.chapters) throw new Error(`${b.id}: chapter count mismatch`);

  const text: Record<'krv' | 'nkjv', BibleBookText> = {
    krv: { book: b.id, translation: 'krv', chapters: [] },
    nkjv: { book: b.id, translation: 'nkjv', chapters: [] },
  };
  const verses: number[] = [];
  for (const ch of a.chapters) {
    const kv: BibleBookText['chapters'][number]['verses'] = [];
    const ev: BibleBookText['chapters'][number]['verses'] = [];
    let max = 0;
    for (const r of ch.rows) {
      if (r.ko && r.koLabel) kv.push({ n: parseInt(r.koLabel, 10), label: r.koLabel, t: r.ko });
      if (r.en && r.enLabel) ev.push({ n: parseInt(r.enLabel, 10), label: r.enLabel, t: r.en });
      for (const l of [r.koLabel, r.enLabel]) if (l) max = Math.max(max, ...l.split('-').map(Number));
    }
    text.krv.chapters.push({ c: ch.c, verses: kv });
    text.nkjv.chapters.push({ c: ch.c, verses: ev });
    verses.push(max);
    totals.krv += kv.length;
    totals.nkjv += ev.length;
    totals.chapters++;
  }
  for (const t of ['krv', 'nkjv'] as const) {
    if (writeJson(path.join(PUBLIC_DATA, 'bible', t, `${b.id}.json`), text[t], false)) changed++;
  }
  const division = CANON_BY_ID.get(b.id)!.division;
  canon.push({
    id: b.id,
    num: b.num,
    testament: b.testament,
    chapters: b.chapters,
    name: { ko: b.ko, en: b.en },
    abbr: { ko: c.koAbbr, en: b.enAbbr },
    division,
    verses,
  });
}

writeJson(CANON_FILE, canon);
writeJson(path.join(PUBLIC_DATA, 'bible/private.json'), {
  note: 'Generated locally. Git-ignored. Lists translations that must not be published.',
  translations: [TRANSLATIONS.nkjv].map((t) => ({ id: t.id, lang: t.lang, name: t.name, license: t.license, path: `bible/${t.id}` })),
});

console.log(`books 66 · chapters ${totals.chapters} · KRV verses ${totals.krv} · NKJV verses ${totals.nkjv}`);
console.log(`wrote ${changed} changed book files → public/data/bible/{krv,nkjv}/  (nkjv is git-ignored)`);
console.log(`canon → ${path.relative(process.cwd(), CANON_FILE)}`);
