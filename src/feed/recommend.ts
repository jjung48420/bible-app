/**
 * Discover feed ranking — small, local and explainable.
 *
 * Each candidate gets a score from a handful of named signals; the top of the
 * list is sampled with a little randomness. The chosen signal with the biggest
 * contribution becomes the card's "reason" (shown in the UI).
 *
 *   + unseen content (strongest)
 *   + content written in the reader's language, authored > extracted
 *   + related to things the reader saved or learned recently
 *   + matches explicit interests / tags of saved cards
 *   + learned content that is due for a revisit (spaced: 3d → 10d → 30d → 90d)
 *   − seen recently but not learned
 *   − same book / same type as the last few cards (diversity)
 *   × excluded: anything in the recent window
 */
import type { IndexItem, Lang } from '../schema/content';
import type { ProgressRecord } from '../storage/db';

export type Reason = 'new' | 'review' | 'related' | 'interest' | 'seen';

export interface RankContext {
  items: IndexItem[];
  progress: Map<string, ProgressRecord>;
  /** Ids already in the feed, oldest first. */
  history: string[];
  bookmarks: Set<string>;
  interests: string[];
  lang: Lang;
  includeOtherLang: boolean;
  includeExtracts: boolean;
  now: number;
  rng?: () => number;
}

export interface FeedPick {
  id: string;
  reason: Reason;
  score: number;
}

const DAY = 86_400_000;
export const REVIEW_INTERVALS = [3, 10, 30, 90].map((d) => d * DAY);
export const RECENT_WINDOW = 60;

export function nextReviewAt(learnedAt: number, reviewCount: number) {
  return learnedAt + REVIEW_INTERVALS[Math.min(reviewCount, REVIEW_INTERVALS.length - 1)];
}

/** Does the item exist in the reader's language (or has the reader opted in to the other one)? */
export const inLanguage = (it: IndexItem, lang: Lang, includeOtherLang: boolean) => it.langs.includes(lang) || (includeOtherLang && it.langs.length > 0);

/** Is this item visible under the reader's language / content settings? */
export function eligible(it: IndexItem, ctx: Pick<RankContext, 'lang' | 'includeOtherLang' | 'includeExtracts'>): boolean {
  const has = it.langs.includes(ctx.lang);
  if (!inLanguage(it, ctx.lang, ctx.includeOtherLang)) return false;
  if (!ctx.includeExtracts) {
    const origin = it.origins[has ? ctx.lang : it.langs[0]];
    if (origin === 'source_extract') return false;
  }
  return true;
}

export function rankFeed(ctx: RankContext, count: number): FeedPick[] {
  const rng = ctx.rng ?? Math.random;
  const recent = new Set(ctx.history.slice(-RECENT_WINDOW));
  const last = ctx.history.slice(-4).map((id) => ctx.items.find((i) => i.id === id)).filter(Boolean) as IndexItem[];

  // affinity sources: saved + recently learned
  const affinity = new Set<string>();
  const tagWeight = new Map<string, number>();
  for (const t of ctx.interests) tagWeight.set(t, 2);
  const learnedRecent = [...ctx.progress.values()]
    .filter((p) => p.learnedAt && ctx.now - p.learnedAt < 14 * DAY)
    .map((p) => p.id);
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  for (const id of [...ctx.bookmarks, ...learnedRecent]) {
    const it = byId.get(id);
    if (!it) continue;
    for (const r of it.related) affinity.add(r);
    for (const t of it.tags) tagWeight.set(t, Math.max(tagWeight.get(t) ?? 0, 1));
  }

  const scored: FeedPick[] = [];
  for (const it of ctx.items) {
    if (recent.has(it.id) || !eligible(it, ctx)) continue;
    const p = ctx.progress.get(it.id);
    const signals: [Reason, number][] = [];
    let score = 1;

    if (!p) signals.push(['new', 4]);
    else if (p.learnedAt) {
      const due = p.nextReviewAt ?? nextReviewAt(p.learnedAt, p.reviewCount);
      if (due > ctx.now) continue; // learned and not due: keep it out of the way
      signals.push(['review', 1.5]);
    } else {
      const since = ctx.now - p.lastSeen;
      signals.push(['seen', since < 2 * DAY ? -4 : since < 7 * DAY ? -1 : 0.5]);
    }

    // language & quality
    if (it.langs.includes(ctx.lang)) score += 2;
    const origin = it.origins[ctx.lang] ?? it.origins[it.langs[0]];
    if (origin === 'authored' || origin === 'translated') score += 2.5;
    else if (origin === 'source_translation') score += 1;
    if (it.status === 'verified' || it.status === 'published') score += 0.5;

    // relatedness & interests
    if (affinity.has(it.id)) signals.push(['related', 2]);
    let tagScore = 0;
    for (const t of it.tags) tagScore += tagWeight.get(t) ?? 0;
    if (tagScore) signals.push(['interest', Math.min(tagScore, 3)]);

    // diversity
    for (const [k, l] of last.entries()) {
      const recency = (k + 1) / last.length; // most recent weighs most
      if (l.book && it.book === l.book) score -= 2.2 * recency;
      if (l.type === it.type) score -= 0.7 * recency;
    }
    // a chapter is more meaningful once its book overview is known
    if (it.type === 'chapter_overview' && it.book && !ctx.progress.has(`book:${it.book}`)) score -= 0.6;

    for (const [, v] of signals) score += v;
    score += rng() * 2.5;
    const best = signals.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
    scored.push({ id: it.id, reason: best?.[0] ?? 'seen', score });
  }

  scored.sort((a, b) => b.score - a.score);
  // pick sequentially so diversity applies within the batch too
  const out: FeedPick[] = [];
  const pool = scored.slice(0, Math.max(count * 6, 40));
  const history = [...ctx.history];
  while (out.length < count && pool.length) {
    const lastBooks = history.slice(-3).map((id) => byId.get(id)?.book);
    let idx = pool.findIndex((p) => !lastBooks.includes(byId.get(p.id)?.book) || !byId.get(p.id)?.book);
    if (idx < 0) idx = 0;
    // occasional exploration: take a lower-ranked candidate
    if (rng() < 0.15 && pool.length > 5) idx = Math.floor(rng() * Math.min(pool.length, 12));
    const [p] = pool.splice(idx, 1);
    out.push(p);
    history.push(p.id);
  }
  return out;
}

/** Ordered sequence for a Book Journey: overview → background → chapters. */
export function journeySequence(book: string, items: IndexItem[], chapters: number): string[] {
  const ids = new Set(items.map((i) => i.id));
  const seq: string[] = [];
  if (ids.has(`book:${book}`)) seq.push(`book:${book}`);
  const bookItem = items.find((i) => i.id === `book:${book}`);
  const background = items
    .filter((i) => i.type === 'historical_context' && (i.book === book || bookItem?.related.includes(i.id) || i.related.includes(`book:${book}`) || i.related.some((r) => r.startsWith(`chapter:${book}.`))))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .slice(0, 3)
    .map((i) => i.id);
  seq.push(...background);
  for (let c = 1; c <= chapters; c++) if (ids.has(`chapter:${book}.${c}`)) seq.push(`chapter:${book}.${c}`);
  return seq;
}
