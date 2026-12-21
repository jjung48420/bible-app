/**
 * Scripture reference parsing and formatting.
 *
 * Ref strings look like GEN.1, GEN.1-3, GEN.1.26, GEN.1.26-28, GEN.1.1-2.3.
 */
import type { BookId, Lang } from '../schema/content';

export interface ParsedRef {
  book: BookId;
  chapter: number;
  verse?: number;
  endChapter?: number;
  endVerse?: number;
}

const RE = /^([1-3]?[A-Z]{2,3})\.(\d+)(?:\.(\d+))?(?:-(\d+)(?:\.(\d+))?)?$/;

export function parseRef(ref: string): ParsedRef | null {
  const m = RE.exec(ref);
  if (!m) return null;
  const [, book, c, v, e1, e2] = m;
  const chapter = Number(c);
  const verse = v ? Number(v) : undefined;
  const out: ParsedRef = { book, chapter, verse };
  if (e1) {
    if (e2) {
      out.endChapter = Number(e1);
      out.endVerse = Number(e2);
    } else if (verse !== undefined) {
      out.endChapter = chapter;
      out.endVerse = Number(e1);
    } else {
      out.endChapter = Number(e1);
    }
  }
  return out;
}

/** First chapter id ("GEN.1") a ref points at. */
export function refChapterKey(ref: string): string | null {
  const p = parseRef(ref);
  return p ? `${p.book}.${p.chapter}` : null;
}

export interface BookNames {
  name: Record<Lang, string>;
  abbr: Record<Lang, string>;
}

/**
 * Human-readable reference.
 *   ko: 창세기 1:26-28   (short: 창 1:26-28)   whole chapter: 창세기 1장
 *   en: Genesis 1:26-28  (short: Gen. 1:26-28) whole chapter: Genesis 1
 */
export function formatRef(ref: string, lang: Lang, names: BookNames | undefined, short = false): string {
  const p = parseRef(ref);
  if (!p) return ref;
  const bookName = names ? (short ? names.abbr[lang] : names.name[lang]) : p.book;
  const sep = lang === 'ko' && !short ? ' ' : ' ';
  if (p.verse === undefined) {
    if (p.endChapter !== undefined) {
      return lang === 'ko' ? `${bookName}${sep}${p.chapter}-${p.endChapter}장` : `${bookName}${sep}${p.chapter}–${p.endChapter}`;
    }
    return lang === 'ko' ? `${bookName}${sep}${p.chapter}장` : `${bookName}${sep}${p.chapter}`;
  }
  let s = `${bookName}${sep}${p.chapter}:${p.verse}`;
  if (p.endVerse !== undefined) {
    s += p.endChapter !== undefined && p.endChapter !== p.chapter ? `–${p.endChapter}:${p.endVerse}` : `-${p.endVerse}`;
  }
  return s;
}

/**
 * Verse selection for a ref within a single chapter's verse list.
 * Returns verse numbers [start, end] for the given chapter, or null if the
 * ref does not touch that chapter.
 */
export function verseSpanInChapter(
  ref: ParsedRef,
  chapter: number,
  lastVerse: number,
): [number, number] | null {
  const endC = ref.endChapter ?? ref.chapter;
  if (chapter < ref.chapter || chapter > endC) return null;
  const start = chapter === ref.chapter ? (ref.verse ?? 1) : 1;
  let end: number;
  if (chapter === endC) {
    if (ref.endVerse !== undefined) end = ref.endVerse;
    else if (ref.endChapter === undefined && ref.verse !== undefined) end = ref.verse;
    else end = lastVerse;
  } else end = lastVerse;
  return [start, Math.min(end, lastVerse)];
}

export const chapterId = (book: BookId, chapter: number) => `chapter:${book}.${chapter}` as const;
export const bookId = (book: BookId) => `book:${book}` as const;
