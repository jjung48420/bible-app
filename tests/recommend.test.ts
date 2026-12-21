import { describe, expect, it } from 'vitest';
import { eligible, journeySequence, nextReviewAt, rankFeed, RECENT_WINDOW, type RankContext } from '../src/feed/recommend';
import type { IndexItem } from '../src/schema/content';
import type { ProgressRecord } from '../src/storage/db';

const DAY = 86_400_000;
const BOOKS = ['GEN', 'EXO', 'RUT', 'JON', 'DAN', 'MRK', 'ROM', 'REV'];
function item(id: string, extra: Partial<IndexItem> = {}): IndexItem {
  const [, key] = id.split(':');
  const book = key.split('.')[0];
  return {
    id: id as IndexItem['id'],
    type: id.startsWith('book:') ? 'book_overview' : 'chapter_overview',
    book,
    chapter: id.startsWith('chapter:') ? Number(key.split('.')[1]) : undefined,
    tags: [],
    langs: ['ko', 'en'],
    status: 'needs_review',
    origins: { ko: 'authored', en: 'translated' },
    related: [],
    shard: book,
    ...extra,
  };
}
const items: IndexItem[] = BOOKS.flatMap((b) => [item(`book:${b}`), ...[1, 2, 3, 4, 5].map((c) => item(`chapter:${b}.${c}`))]);

function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const ctx = (over: Partial<RankContext> = {}): RankContext => ({
  items,
  progress: new Map(),
  history: [],
  bookmarks: new Set(),
  interests: [],
  lang: 'ko',
  includeOtherLang: true,
  includeExtracts: true,
  now: Date.now(),
  rng: seeded(),
  ...over,
});

describe('rankFeed', () => {
  it('returns the requested count without duplicates', () => {
    const picks = rankFeed(ctx(), 12);
    expect(picks).toHaveLength(12);
    expect(new Set(picks.map((p) => p.id)).size).toBe(12);
  });

  it('keeps diversity: no book three times in a row', () => {
    let history: string[] = [];
    for (let i = 0; i < 4; i++) history = [...history, ...rankFeed(ctx({ history, rng: seeded(i + 3) }), 10).map((p) => p.id)];
    const books = history.map((id) => items.find((i) => i.id === id)!.book);
    for (let i = 2; i < books.length; i++) expect(books[i] === books[i - 1] && books[i] === books[i - 2]).toBe(false);
    expect(new Set(books).size).toBeGreaterThanOrEqual(6);
  });

  it('never repeats anything in the recent window', () => {
    const history = items.slice(0, 30).map((i) => i.id);
    const picks = rankFeed(ctx({ history }), 10);
    for (const p of picks) expect(history.slice(-RECENT_WINDOW)).not.toContain(p.id);
  });

  it('prefers unseen content and hides learned content until due', () => {
    const now = Date.now();
    const progress = new Map<string, ProgressRecord>();
    for (const it of items.slice(0, 40)) progress.set(it.id, { id: it.id, seenCount: 1, firstSeen: now - DAY, lastSeen: now - DAY / 2, learnedAt: now - DAY / 2, reviewCount: 0 });
    const picks = rankFeed(ctx({ progress, now }), 8);
    for (const p of picks) expect(progress.has(p.id)).toBe(false);
    expect(picks.every((p) => p.reason !== 'review')).toBe(true);
  });

  it('brings learned content back for review when due', () => {
    const now = Date.now();
    const progress = new Map<string, ProgressRecord>();
    for (const it of items) progress.set(it.id, { id: it.id, seenCount: 1, firstSeen: now - 40 * DAY, lastSeen: now - 20 * DAY, learnedAt: now - 20 * DAY, reviewCount: 1 });
    const picks = rankFeed(ctx({ progress, now }), 5);
    expect(picks.length).toBe(5);
    expect(picks.every((p) => p.reason === 'review')).toBe(true);
  });

  it('boosts items related to bookmarks', () => {
    const rel = items.map((i) => (i.id === 'book:DAN' ? { ...i, related: ['chapter:REV.3' as IndexItem['id']] } : i));
    const hits = [1, 2, 3, 4, 5, 6].filter((s) => rankFeed(ctx({ items: rel, bookmarks: new Set(['book:DAN']), rng: seeded(s) }), 6).some((p) => p.id === 'chapter:REV.3'));
    expect(hits.length).toBeGreaterThanOrEqual(4);
  });

  it('respects language and extract settings', () => {
    const en = item('chapter:ROM.9', { langs: ['en'], origins: { en: 'source_extract' } });
    expect(eligible(en, { lang: 'ko', includeOtherLang: false, includeExtracts: true })).toBe(false);
    expect(eligible(en, { lang: 'ko', includeOtherLang: true, includeExtracts: false })).toBe(false);
    expect(eligible(en, { lang: 'ko', includeOtherLang: true, includeExtracts: true })).toBe(true);
  });

  it('spaces reviews out', () => {
    const t = 0;
    expect(nextReviewAt(t, 0)).toBe(3 * DAY);
    expect(nextReviewAt(t, 1)).toBe(10 * DAY);
    expect(nextReviewAt(t, 9)).toBe(90 * DAY);
  });
});

describe('journeySequence', () => {
  it('orders overview, background, chapters', () => {
    const hist = item('history:assyria', { type: 'historical_context', book: '2KI', related: ['chapter:JON.1' as IndexItem['id']] });
    const seq = journeySequence('JON', [...items, hist], 5);
    expect(seq).toEqual(['book:JON', 'history:assyria', 'chapter:JON.1', 'chapter:JON.2', 'chapter:JON.3', 'chapter:JON.4', 'chapter:JON.5']);
  });
});
