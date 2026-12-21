/** Loading/saving content entries and canon helpers for the pipeline. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { BookMeta, ContentEntry, ContentType, SourceDef } from '../../src/schema/content';
import { parseRef } from '../../src/lib/refs';
import { CANON_FILE, ENTRIES_DIR, SOURCES_FILE } from './paths';
import { listJson, readJson, writeJson } from './io';

export type CanonEntry = BookMeta & { verses: number[] };

export const TYPE_DIR: Record<ContentType, string> = {
  book_overview: 'book',
  chapter_overview: 'chapter',
  historical_context: 'history',
  character: 'person',
  location: 'place',
  concept: 'concept',
};
export const PREFIX_TYPE: Record<string, ContentType> = {
  book: 'book_overview',
  chapter: 'chapter_overview',
  history: 'historical_context',
  person: 'character',
  place: 'location',
  concept: 'concept',
};

export function entryPath(id: string): string {
  const [prefix, key] = id.split(':');
  const type = PREFIX_TYPE[prefix];
  if (!type) throw new Error(`no content type for id ${id}`);
  if (prefix === 'chapter') {
    const book = key.split('.')[0];
    return path.join(ENTRIES_DIR, 'chapter', book, `${key}.json`);
  }
  return path.join(ENTRIES_DIR, TYPE_DIR[type], `${key}.json`);
}

export const loadEntry = (id: string): ContentEntry | null => {
  const p = entryPath(id);
  return existsSync(p) ? readJson<ContentEntry>(p) : null;
};
export const saveEntry = (e: ContentEntry) => writeJson(entryPath(e.id), e);

export function loadAllEntries(): { file: string; data: unknown }[] {
  return listJson(ENTRIES_DIR).map((file) => ({ file, data: readJson(file) }));
}

export function loadCanon(): CanonEntry[] {
  if (!existsSync(CANON_FILE)) throw new Error('content/canon.json missing — run `npm run import:bible` first');
  return readJson<CanonEntry[]>(CANON_FILE);
}
export const loadSources = () => readJson<SourceDef[]>(SOURCES_FILE);

/** Validate a ref against canon; returns an error string or null. */
export function checkRef(ref: string, canon: Map<string, CanonEntry>): string | null {
  const p = parseRef(ref);
  if (!p) return `unparseable ref ${ref}`;
  const b = canon.get(p.book);
  if (!b) return `unknown book in ${ref}`;
  const check = (c: number, v?: number) => {
    if (c < 1 || c > b.chapters) return `chapter out of range in ${ref}`;
    if (v !== undefined && (v < 1 || v > b.verses[c - 1])) return `verse out of range in ${ref}`;
    return null;
  };
  return check(p.chapter, p.verse) ?? (p.endChapter ? check(p.endChapter, p.endVerse) : null);
}

/**
 * Target selectors used by the CLI:
 *   GEN          book overview + every chapter of Genesis
 *   GEN.3        one chapter
 *   GEN.1-11     chapter range
 *   book:GEN     only the book overview
 *   chapter:GEN.3, person:david …   explicit entity ids
 */
export function expandTargets(args: string[], canon: CanonEntry[]): string[] {
  const byId = new Map(canon.map((b) => [b.id, b]));
  const out: string[] = [];
  for (const a of args) {
    if (a.includes(':')) {
      out.push(a);
      continue;
    }
    const m = /^([1-3]?[A-Z]{2,3})(?:\.(\d+)(?:-(\d+))?)?$/.exec(a.toUpperCase());
    if (!m || !byId.has(m[1])) throw new Error(`bad target: ${a}`);
    const b = byId.get(m[1])!;
    if (!m[2]) {
      out.push(`book:${b.id}`);
      for (let c = 1; c <= b.chapters; c++) out.push(`chapter:${b.id}.${c}`);
    } else {
      const from = Number(m[2]);
      const to = Math.min(Number(m[3] ?? m[2]), b.chapters);
      for (let c = from; c <= to; c++) out.push(`chapter:${b.id}.${c}`);
    }
  }
  return [...new Set(out)];
}
