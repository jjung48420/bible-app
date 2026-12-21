/**
 * Source-extract drafts: deterministic entries built verbatim from the cited
 * source, so every book and chapter has *something* reviewable before authored
 * content exists. They are always status "draft" with origin "source_extract".
 */
import path from 'node:path';
import { existsSync } from 'node:fs';
import type { ContentEntry, ContentType, Fact, LocalizedText, Relation, Section, SectionKind } from '../../src/schema/content';
import { CONTENT_SCHEMA_VERSION } from '../../src/schema/content';
import { formatRef, parseRef } from '../../src/lib/refs';
import { CACHE_DIR } from './paths';
import { readJson, today } from './io';
import { plain } from './tyndale';
import type { CanonEntry } from './entries';

interface CachedNote { ref: string; c: number; v: number; ec: number; ev?: number; text: string }
interface CachedIntro { book: string; summary: Record<string, string>; overview: string; sections: { heading: string; sidebar?: boolean; text: string }[] }
interface CachedArticle { key: string; title: string; ref: string | null; paras: string[]; further: string }

const T = path.join(CACHE_DIR, 'tyndale');
const need = (f: string) => {
  if (!existsSync(f)) throw new Error(`${f} missing — run \`npm run import:sources\` first`);
  return f;
};

let notesCache = new Map<string, CachedNote[]>();
export const notesFor = (book: string): CachedNote[] => {
  if (!notesCache.has(book)) notesCache.set(book, readJson(need(path.join(T, 'notes', `${book}.json`))));
  return notesCache.get(book)!;
};
export const resetNotesCache = () => (notesCache = new Map());
export const intros = () => readJson<CachedIntro[]>(need(path.join(T, 'intros.json')));
export const profiles = () => readJson<CachedArticle[]>(need(path.join(T, 'profiles.json')));
export const themes = () => readJson<CachedArticle[]>(need(path.join(T, 'themes.json')));
export const introsKo = () =>
  existsSync(path.join(CACHE_DIR, 'intros-ko.json'))
    ? readJson<Record<string, Record<string, string>>>(path.join(CACHE_DIR, 'intros-ko.json'))
    : {};

/** First sentences of plain text up to ~maxWords. */
export function lead(text: string, maxWords = 60): string {
  const p = plain(text).replace(/\s+/g, ' ').trim();
  const sentences = p.match(/[^.!?]+[.!?]+["”’)]?(\s|$)/g) ?? [p];
  let out = '';
  for (const s of sentences) {
    const next = (out + s).trim();
    if (out && next.split(' ').length > maxWords) break;
    out = next + ' ';
    if (out.split(' ').length > maxWords * 0.6) break;
  }
  out = out.trim() || p;
  const words = out.split(' ');
  return words.length > maxWords * 1.4 ? words.slice(0, maxWords).join(' ') + '…' : out;
}

const slug = (s: string) =>
  s
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

const baseEntry = (id: string, type: ContentType): ContentEntry => ({
  schema: CONTENT_SCHEMA_VERSION,
  id: id as ContentEntry['id'],
  type,
  version: 1,
  updated: today(),
  refs: [],
  tags: [],
  relations: [],
  sources: [],
  review: { status: 'draft', flags: ['source_extract_unreviewed'] },
  text: {},
});

const testamentTag = (b: CanonEntry) => (b.testament === 'OT' ? 'old-testament' : 'new-testament');

/* ------------------------------------------------------------------ */
/* Book overview                                                      */
/* ------------------------------------------------------------------ */

const INTRO_KIND: [RegExp, SectionKind, Section['basis']?][] = [
  [/setting|background|historical/i, 'setting', 'historical'],
  [/summary|overview/i, 'summary'],
  [/author|date|composition/i, 'authorship'],
  [/meaning|message|theolog/i, 'message', 'interpretation'],
  [/structure|outline|literary/i, 'structure'],
  [/purpose/i, 'purpose'],
  [/audience|recipient/i, 'audience'],
  [/theme/i, 'themes', 'interpretation'],
];

function factsFrom(summary: Record<string, string>, lang: 'en' | 'ko'): Fact[] {
  const facts: Fact[] = [];
  const L = lang === 'ko'
    ? { purpose: '목적', author: '저자', period: '사건 시기', date: '기록 연대', setting: '배경' }
    : { purpose: 'Purpose', author: 'Author', period: 'Period of events', date: 'Date', setting: 'Setting' };
  if (summary.Purpose) facts.push({ key: 'purpose', label: L.purpose, value: summary.Purpose });
  if (summary.Author) {
    const v = summary.Author;
    const traditional = /tradition|전승|전통/i.test(v);
    const disputed = /unknown|uncertain|probably|possibly|perhaps|likely|알 수 없|불확실|아마|가능성|보인다/i.test(v);
    facts.push({ key: 'author', label: L.author, value: v, basis: traditional ? 'tradition' : undefined, disputed: disputed || undefined });
  }
  if (summary.Date) {
    const v = summary.Date;
    const isEvents = /^records|기록함|사건/i.test(v);
    facts.push({
      key: isEvents ? 'period' : 'date',
      label: isEvents ? L.period : L.date,
      value: v,
      disputed: /either|or |probably|possibly|likely|uncertain|ca\.|경|또는|보이나|가능성/.test(v) || undefined,
    });
  }
  if (summary.Setting) facts.push({ key: 'setting', label: L.setting, value: summary.Setting, basis: 'historical' });
  return facts;
}

export function extractBook(b: CanonEntry): ContentEntry {
  const intro = intros().find((i) => i.book === b.id);
  const ko = introsKo()[b.id];
  const e = baseEntry(`book:${b.id}`, 'book_overview');
  e.book = b.id;
  e.refs = [`${b.id}.1-${b.chapters}`.replace(/-1$/, '')];
  if (b.chapters === 1) e.refs = [`${b.id}.1`];
  e.tags = [testamentTag(b)];
  e.sources = [{ source: 'tyndale-osn', locator: `BookIntroSummaries & BookIntros — ${b.name.en}` }];
  if (intro) {
    const sections: Section[] = intro.sections.map((s) => {
      const k = INTRO_KIND.find(([re]) => re.test(s.heading));
      return { kind: k?.[1] ?? 'notes', heading: s.heading, body: s.text, basis: k?.[2] };
    });
    e.text.en = {
      origin: 'source_extract',
      title: b.name.en,
      summary: lead(intro.overview, 75),
      facts: [{ key: 'testament', label: 'Testament', value: b.testament === 'OT' ? 'Old Testament' : 'New Testament' }, ...factsFrom(intro.summary, 'en')],
      sections: [{ kind: 'overview', body: intro.overview }, ...sections],
    };
  }
  if (ko) {
    e.text.ko = {
      origin: 'source_translation',
      translatedFrom: 'en',
      title: b.name.ko,
      summary: ko.overview,
      facts: [{ key: 'testament', label: '구분', value: b.testament === 'OT' ? '구약' : '신약' }, ...factsFrom(ko, 'ko')],
      sections: [],
    };
    e.sources.push({ source: 'tyndale-osn-ko', locator: b.id });
    e.review.flags.push('needs_translation_review');
  }
  return e;
}

/* ------------------------------------------------------------------ */
/* Chapter overview                                                   */
/* ------------------------------------------------------------------ */

const isSection = (n: CachedNote) => n.ec > n.c || (n.ev !== undefined && n.ev > n.v);

/** Cross-references from a chapter's notes → related chapter ids (most cited first). */
function crossRefs(notes: CachedNote[], self: string, limit = 6): Relation[] {
  const count = new Map<string, number>();
  for (const n of notes)
    for (const m of n.text.matchAll(/\(ref:([^)]+)\)/g)) {
      const p = parseRef(m[1]);
      if (!p) continue;
      const key = `${p.book}.${p.chapter}`;
      if (key === self || p.book === self.split('.')[0]) continue;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => ({ type: 'related' as const, target: `chapter:${k}` as Relation['target'] }));
}

export function extractChapter(b: CanonEntry, c: number): ContentEntry {
  const all = notesFor(b.id);
  const inChapter = all.filter((n) => n.c === c);
  const spanning = all.filter((n) => n.c < c && n.ec >= c && isSection(n));
  const sectionNotes = [...spanning, ...inChapter.filter(isSection)];
  const e = baseEntry(`chapter:${b.id}.${c}`, 'chapter_overview');
  e.book = b.id;
  e.chapter = c;
  e.refs = [`${b.id}.${c}`];
  e.relations = [{ type: 'part_of', target: `book:${b.id}` }, ...crossRefs(inChapter, `${b.id}.${c}`)];
  e.sources = [{ source: 'tyndale-osn', locator: `Study notes, ${b.name.en} ${c}` }];
  const names = { name: b.name, abbr: b.abbr };
  const first = sectionNotes.find((n) => n.c === c) ?? sectionNotes[0] ?? inChapter[0];
  const sections: Section[] = sectionNotes.map((n) => ({
    kind: n.c < c ? 'context' : 'summary',
    heading: formatRef(n.ref, 'en', names),
    body: n.text,
    refs: [n.ref],
  }));
  if (first) {
    e.text.en = {
      origin: 'source_extract',
      title: `${b.name.en} ${c}`,
      summary: lead(first.text, 55),
      sections,
    };
  } else {
    e.review.flags.push('missing_sources');
  }
  return e;
}

/* ------------------------------------------------------------------ */
/* Profiles and themes                                                */
/* ------------------------------------------------------------------ */

const PROFILE_TYPE: Record<string, ContentType> = {
  Hittites: 'historical_context', Egypt: 'historical_context', 'Moab and Ammon': 'historical_context',
  'The Philistines': 'historical_context', 'The Amalekites': 'historical_context', Arameans: 'historical_context',
  Assyria: 'historical_context', Babylon: 'historical_context', 'The Medes and Persians': 'historical_context',
  'The Greeks': 'historical_context', 'Hellenistic Kingdoms': 'historical_context', Maccabees: 'historical_context',
  Samaritans: 'historical_context', Rome: 'historical_context', 'The Roman Church': 'historical_context',
  'Roman Emperors': 'historical_context',
  'The Pharisees': 'concept', 'The Sadducees': 'concept', 'The Jewish High Council': 'concept',
  'Jewish Leaders': 'concept', 'The Son of Man': 'concept',
  Corinth: 'location', Ephesus: 'location', Philippi: 'location',
};
const TYPE_PREFIX: Record<ContentType, string> = {
  book_overview: 'book', chapter_overview: 'chapter', historical_context: 'history',
  character: 'person', location: 'place', concept: 'concept',
};

function articleEntry(a: CachedArticle, type: ContentType, order: number, basis: Section['basis'], tag: string): ContentEntry {
  const id = `${TYPE_PREFIX[type]}:${slug(a.title.replace(/^The /, ''))}`;
  const e = baseEntry(id, type);
  e.order = order;
  const furtherRefs = [...a.further.matchAll(/\(ref:([^)]+)\)/g)].map((m) => m[1]);
  e.refs = [...new Set([...(a.ref ? [a.ref] : []), ...furtherRefs])];
  const p = a.ref ? parseRef(a.ref) : null;
  if (p) {
    e.book = p.book;
    e.relations.push({ type: 'related', target: `chapter:${p.book}.${p.chapter}` });
  }
  const chapters = new Set<string>();
  for (const r of furtherRefs) {
    const q = parseRef(r);
    if (q) chapters.add(`${q.book}.${q.chapter}`);
  }
  for (const k of [...chapters].slice(0, 8))
    if (!p || k !== `${p.book}.${p.chapter}`) e.relations.push({ type: 'related', target: `chapter:${k}` });
  e.tags = [tag];
  e.sources = [{ source: 'tyndale-osn', locator: `${type === 'concept' && !PROFILE_TYPE[a.title] ? 'ThemeNotes' : 'Profiles'}: ${a.title}` }];
  const body = a.paras.join('\n\n');
  e.text.en = {
    origin: 'source_extract',
    title: a.title,
    summary: lead(a.paras.find((x) => !x.startsWith('##')) ?? body, 60),
    sections: [{ kind: type === 'character' ? 'role' : 'notes', body, basis }],
    keyVerses: furtherRefs.slice(0, 12).map((ref) => ({ ref })),
  };
  return e;
}

export function extractArticles(): ContentEntry[] {
  const out: ContentEntry[] = [];
  profiles().forEach((a, i) => {
    const type = PROFILE_TYPE[a.title] ?? 'character';
    const tag = { character: 'people', historical_context: 'history', concept: 'groups-and-ideas', location: 'places' }[type as string] ?? 'people';
    out.push(articleEntry(a, type, i, type === 'concept' ? undefined : 'historical', tag));
  });
  themes().forEach((a, i) => out.push(articleEntry(a, 'concept', 1000 + i, 'interpretation', 'theme')));
  // de-duplicate ids (two themes can share a title)
  const seen = new Map<string, number>();
  for (const e of out) {
    const n = seen.get(e.id) ?? 0;
    seen.set(e.id, n + 1);
    if (n) e.id = `${e.id}-${n + 1}` as ContentEntry['id'];
  }
  return out;
}

export type { CachedNote, LocalizedText };

/** Clamp refs to the dataset's versification (sources sometimes number verses differently). */
export function clampRefs(e: ContentEntry, canon: Map<string, CanonEntry>): ContentEntry {
  const fix = (ref: string): string | null => {
    const p = parseRef(ref);
    if (!p) return null;
    const b = canon.get(p.book);
    if (!b || p.chapter > b.chapters) return null;
    const max = (c: number) => b.verses[c - 1];
    let v = p.verse, ec = p.endChapter, ev = p.endVerse;
    if (v && v > max(p.chapter)) {
      if (ec && ec > p.chapter) return `${p.book}.${ec}${ev ? `.1-${Math.min(ev, max(ec))}` : ''}`;
      v = max(p.chapter);
    }
    if (ec && ec > b.chapters) ec = b.chapters;
    if (ec && ev && ev > max(ec)) ev = max(ec);
    let out = `${p.book}.${p.chapter}`;
    if (v) out += `.${v}`;
    if (ec !== undefined) {
      if (ev !== undefined) out += ec === p.chapter ? (ev > (v ?? 0) ? `-${ev}` : '') : `-${ec}.${ev}`;
      else if (ec > p.chapter) out += `-${ec}`;
    }
    return out;
  };
  const many = (refs: string[] | undefined) => refs && [...new Set(refs.map(fix).filter((x): x is string => !!x))];
  e.refs = many(e.refs) ?? [];
  for (const t of Object.values(e.text)) {
    if (!t) continue;
    for (const s of t.sections) if (s.refs) s.refs = many(s.refs);
    if (t.keyVerses) t.keyVerses = t.keyVerses.map((k) => ({ ...k, ref: fix(k.ref) ?? '' })).filter((k) => k.ref);
  }
  return e;
}
