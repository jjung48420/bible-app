/** Content validation: schema, referential integrity and editorial rules. */
import path from 'node:path';
import { ContentEntry, ENTITY_PREFIXES } from '../../src/schema/content';
import type { ContentEntry as Entry, SourceDef } from '../../src/schema/content';
import { type CanonEntry, PREFIX_TYPE, checkRef, entryPath } from './entries';

export interface Issue { id: string; file?: string; level: 'error' | 'warning'; msg: string }

const KO_SUMMARY_MAX = 280; // characters
const EN_SUMMARY_MAX = 95; // words

export function validateEntries(
  raw: { file: string; data: unknown }[],
  canon: CanonEntry[],
  sources: SourceDef[],
): { entries: Entry[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const canonMap = new Map(canon.map((b) => [b.id, b]));
  const sourceIds = new Set(sources.map((s) => s.id));
  const entries: Entry[] = [];

  for (const { file, data } of raw) {
    const r = ContentEntry.safeParse(data);
    const id = (data as { id?: string })?.id ?? path.basename(file);
    if (!r.success) {
      for (const iss of r.error.issues.slice(0, 5))
        issues.push({ id, file, level: 'error', msg: `${iss.path.join('.')}: ${iss.message}` });
      continue;
    }
    entries.push(r.data);
  }

  const ids = new Set(entries.map((e) => e.id));
  const add = (e: Entry, level: Issue['level'], msg: string) => issues.push({ id: e.id, level, msg });

  for (const e of entries) {
    const [prefix] = e.id.split(':');
    if (PREFIX_TYPE[prefix] !== e.type) add(e, 'error', `id prefix "${prefix}" does not match type ${e.type}`);
    try {
      const expected = entryPath(e.id);
      const actual = raw.find((x) => (x.data as { id?: string }).id === e.id)?.file;
      if (actual && path.resolve(actual) !== path.resolve(expected)) add(e, 'error', `file should be at ${path.relative(process.cwd(), expected)}`);
    } catch (err) {
      add(e, 'error', String(err));
    }
    if (e.book && !canonMap.has(e.book)) add(e, 'error', `unknown book ${e.book}`);
    if (e.type === 'chapter_overview') {
      if (!e.book || !e.chapter) add(e, 'error', 'chapter overview needs book and chapter');
      else if (e.id !== `chapter:${e.book}.${e.chapter}`) add(e, 'error', 'id must be chapter:<BOOK>.<n>');
    }
    if (e.type === 'book_overview' && e.id !== `book:${e.book}`) add(e, 'error', 'id must be book:<BOOK>');

    const allRefs = [
      ...e.refs,
      ...Object.values(e.text).flatMap((t) => [
        ...(t?.keyVerses ?? []).map((k) => k.ref),
        ...(t?.sections ?? []).flatMap((s) => s.refs ?? []),
      ]),
    ];
    for (const ref of new Set(allRefs)) {
      const err = checkRef(ref, canonMap);
      if (err) add(e, 'error', err);
    }
    for (const rel of e.relations) {
      const [p] = rel.target.split(':');
      if (!ENTITY_PREFIXES.includes(p as never)) add(e, 'error', `bad relation target ${rel.target}`);
      else if (PREFIX_TYPE[p] && !ids.has(rel.target))
        add(e, p === 'book' || p === 'chapter' ? 'error' : 'warning', `relation target does not exist: ${rel.target}`);
    }
    for (const s of e.sources) if (!sourceIds.has(s.source)) add(e, 'error', `unknown source "${s.source}" (add it to content/sources.json)`);

    const langs = Object.keys(e.text);
    if (!langs.length) add(e, 'warning', 'no localized text');
    for (const [lang, t] of Object.entries(e.text)) {
      if (!t) continue;
      const strict = t.origin === 'authored' || t.origin === 'translated';
      if (strict && lang === 'ko' && t.summary.length > KO_SUMMARY_MAX) add(e, 'warning', `ko summary is ${t.summary.length} chars (> ${KO_SUMMARY_MAX}); move detail into sections`);
      if (strict && lang === 'en' && t.summary.split(/\s+/).length > EN_SUMMARY_MAX) add(e, 'warning', `en summary is ${t.summary.split(/\s+/).length} words (> ${EN_SUMMARY_MAX})`);
      if (t.origin === 'authored' && !e.sources.length) add(e, 'warning', `authored ${lang} text without sources`);
      if (t.origin === 'translated' && !t.translatedFrom) add(e, 'warning', `${lang} translation without translatedFrom`);
      // Scripture must come from the Bible text, never be typed into commentary as a quote.
      if (/「[^」]{40,}」/.test(t.summary)) add(e, 'warning', `${lang} summary may contain a long quotation; quote via keyVerses instead`);
    }
    if (Object.values(e.text).some((t) => t?.origin === 'authored') && !e.review.flags.includes('ai_generated') && !e.review.reviewedBy)
      add(e, 'warning', 'authored content without ai_generated flag or reviewer — record who wrote it');
    if ((e.review.status === 'verified' || e.review.status === 'published') && e.review.flags.includes('source_extract_unreviewed'))
      add(e, 'error', 'verified entry still flagged source_extract_unreviewed');
  }
  return { entries, issues };
}
