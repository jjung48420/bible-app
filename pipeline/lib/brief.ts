/**
 * Generation briefs: a self-contained markdown file per target that gives a
 * writer (a person, or an LLM such as a Claude Code session) everything needed
 * to author one entry: the rules, the Bible text, the source notes, the
 * existing draft and the output path. No API is called here.
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import type { BibleBookText, ContentEntry } from '../../src/schema/content';
import { formatRef } from '../../src/lib/refs';
import { BRIEFS_DIR, INBOX_DIR, PUBLIC_DATA, ROOT } from './paths';
import { readJson } from './io';
import type { CanonEntry } from './entries';
import { intros, introsKo, notesFor } from './extract';

const bibleCache = new Map<string, BibleBookText | null>();
function bible(t: string, book: string): BibleBookText | null {
  const k = `${t}/${book}`;
  if (!bibleCache.has(k)) {
    try {
      bibleCache.set(k, readJson<BibleBookText>(path.join(PUBLIC_DATA, 'bible', t, `${book}.json`)));
    } catch {
      bibleCache.set(k, null);
    }
  }
  return bibleCache.get(k)!;
}

const chapterText = (t: string, book: string, c: number) =>
  bible(t, book)?.chapters[c - 1]?.verses.map((v) => `${v.label} ${v.t}`).join('\n') ?? '(not available)';

export const briefPath = (id: string) => path.join(BRIEFS_DIR, `${id.replace(':', '__')}.md`);
export const inboxPath = (id: string) => path.join(INBOX_DIR, `${id.replace(':', '__')}.json`);

export function buildBrief(id: string, canon: CanonEntry[], existing: ContentEntry | null, knownTags: string[]): string {
  const guide = readFileSync(path.join(ROOT, 'pipeline/prompts/authoring-guide.md'), 'utf8');
  const [prefix, key] = id.split(':');
  const parts: string[] = [];
  parts.push(`# Brief: ${id}\n`);
  parts.push(`Write the entry and save it as \`${path.relative(ROOT, inboxPath(id))}\`. Today is ${new Date().toISOString().slice(0, 10)}.\n`);
  parts.push(guide);
  parts.push(`\n## Existing tags\n${knownTags.join(', ') || '(none yet)'}\n`);

  const bookId = prefix === 'chapter' ? key.split('.')[0] : prefix === 'book' ? key : existing?.book;
  const b = canon.find((x) => x.id === bookId);
  if (b) {
    const intro = intros().find((i) => i.book === b.id);
    const ko = introsKo()[b.id];
    parts.push(`\n## Book: ${b.name.ko} / ${b.name.en} (${b.id}, ${b.chapters} chapters)\n`);
    if (intro) {
      parts.push('### Tyndale book introduction summary');
      for (const [k, v] of Object.entries(intro.summary)) parts.push(`- **${k}:** ${v}`);
      parts.push(`\n### Tyndale book introduction (source: tyndale-osn)\n${intro.overview}\n`);
      const full = prefix === 'book';
      for (const s of intro.sections) parts.push(`#### ${s.heading}\n${full ? s.text : s.text.slice(0, 1500) + (s.text.length > 1500 ? ' …' : '')}\n`);
    }
    if (ko) parts.push(`### 기존 한국어 요약 번역 (tyndale-osn-ko)\n${Object.entries(ko).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n`);
  }

  if (prefix === 'chapter' && b) {
    const c = Number(key.split('.')[1]);
    const names = { name: b.name, abbr: b.abbr };
    if (c > 1) parts.push(`\n## Previous chapter (${b.name.ko} ${c - 1}장) — KRV, for context\n${chapterText('krv', b.id, c - 1).slice(0, 2500)}\n`);
    parts.push(`\n## ${b.name.ko} ${c}장 — KRV (개역한글)\n${chapterText('krv', b.id, c)}\n`);
    parts.push(`\n## ${b.name.en} ${c} — NKJV (reference only; do not quote in prose)\n${chapterText('nkjv', b.id, c)}\n`);
    const notes = notesFor(b.id).filter((n) => n.c === c || (n.c < c && n.ec >= c));
    parts.push(`\n## Tyndale study notes for ${b.name.en} ${c} (source: tyndale-osn; cite as "Study note ${b.name.en} c:v")\n`);
    for (const n of notes) parts.push(`### ${formatRef(n.ref, 'en', names)}\n${n.text}\n`);
    if (c < b.chapters) parts.push(`\n## Next chapter opening (${b.name.ko} ${c + 1}장) — KRV\n${chapterText('krv', b.id, c + 1).slice(0, 800)}\n`);
  }

  if (existing) {
    const authored = Object.values(existing.text).some((t) => t?.origin === 'authored');
    parts.push(`\n## Existing entry (${authored ? 'authored — improve it, keep what is good, bump version' : 'source extract — use as raw material'})\n\`\`\`json\n${JSON.stringify(existing, null, 2).slice(0, 12000)}\n\`\`\`\n`);
  }
  return parts.join('\n');
}
