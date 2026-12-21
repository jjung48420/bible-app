import { describe, expect, it } from 'vitest';
import { formatRef, parseRef, verseSpanInChapter } from '../src/lib/refs';
import { bookFromAlias } from '../src/lib/canon';

const RUTH = { name: { ko: '룻기', en: 'Ruth' }, abbr: { ko: '룻', en: 'Ruth' } };

describe('parseRef', () => {
  it('parses all ref shapes', () => {
    expect(parseRef('GEN.1')).toEqual({ book: 'GEN', chapter: 1, verse: undefined });
    expect(parseRef('GEN.1-3')).toMatchObject({ chapter: 1, endChapter: 3 });
    expect(parseRef('GEN.1.26-28')).toMatchObject({ chapter: 1, verse: 26, endChapter: 1, endVerse: 28 });
    expect(parseRef('GEN.1.1-2.3')).toMatchObject({ chapter: 1, verse: 1, endChapter: 2, endVerse: 3 });
    expect(parseRef('1CO.13.4')).toMatchObject({ book: '1CO', chapter: 13, verse: 4 });
  });
  it('rejects garbage', () => {
    expect(parseRef('Genesis 1')).toBeNull();
    expect(parseRef('')).toBeNull();
  });
});

describe('formatRef', () => {
  it('formats Korean and English', () => {
    expect(formatRef('RUT.1', 'ko', RUTH)).toBe('룻기 1장');
    expect(formatRef('RUT.1', 'en', RUTH)).toBe('Ruth 1');
    expect(formatRef('RUT.1.16-17', 'ko', RUTH)).toBe('룻기 1:16-17');
    expect(formatRef('RUT.1.22-2.3', 'en', RUTH)).toBe('Ruth 1:22–2:3');
  });
});

describe('verseSpanInChapter', () => {
  it('handles cross-chapter ranges', () => {
    const p = parseRef('GEN.1.29-2.3')!;
    expect(verseSpanInChapter(p, 1, 31)).toEqual([29, 31]);
    expect(verseSpanInChapter(p, 2, 25)).toEqual([1, 3]);
    expect(verseSpanInChapter(p, 3, 24)).toBeNull();
  });
  it('treats a single verse as a one-verse span', () => {
    expect(verseSpanInChapter(parseRef('JHN.3.16')!, 3, 36)).toEqual([16, 16]);
  });
});

describe('bookFromAlias', () => {
  it('normalizes source abbreviations', () => {
    expect(bookFromAlias('IChr')).toBe('1CH');
    expect(bookFromAlias('1Chr')).toBe('1CH');
    expect(bookFromAlias('IIIJn')).toBe('3JN');
    expect(bookFromAlias('Isa')).toBe('ISA'); // not "1sa"
    expect(bookFromAlias('Pr')).toBe('PRO');
    expect(bookFromAlias('Hagg')).toBe('HAG');
    expect(bookFromAlias('Nope')).toBeUndefined();
  });
});
