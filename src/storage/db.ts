/**
 * Local persistence (IndexedDB). Everything personal lives here and survives
 * app updates: the service worker only replaces app/content caches.
 *
 * Stores
 *   progress   one record per content id: seen counts, learned, review schedule
 *   bookmarks  saved cards with a small snapshot for search/filter
 *   kv         settings, feed position, journey positions, interests
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ContentType, Lang } from '../schema/content';

export interface ProgressRecord {
  id: string;
  seenCount: number;
  firstSeen: number;
  lastSeen: number;
  learnedAt?: number;
  /** Spaced-repetition hooks (future quizzes): number of revisits and next due time. */
  reviewCount: number;
  nextReviewAt?: number;
  /** Future: quiz attempts. */
  quiz?: { at: number; correct: boolean; q?: string }[];
}

export interface BookmarkRecord {
  id: string;
  createdAt: number;
  title: string;
  summary?: string;
  type: ContentType;
  book?: string;
  chapter?: number;
  lang: Lang;
}

export type ThemePref = 'system' | 'light' | 'dark';
export interface Settings {
  theme: ThemePref;
  /** Interface, commentary and Bible text all follow this one choice. */
  lang: Lang;
  translation: string; // preferred translation; used only when it matches `lang`
  /** Opt-in: also show content that does not exist in `lang` yet (marked EN). */
  includeOtherLang: boolean;
  includeExtracts: boolean;
  textScale: number; // 0.9 / 1 / 1.12 / 1.25
  interests: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  lang: 'ko',
  translation: 'krv',
  includeOtherLang: false,
  includeExtracts: true,
  textScale: 1,
  interests: [],
};

/**
 * Fill in defaults and upgrade settings saved before there was a single
 * language choice (they mixed languages by default, so that is switched off).
 */
export function normalizeSettings(saved?: Partial<Settings> & { uiLang?: Lang; contentLang?: Lang }): Settings {
  if (!saved) return DEFAULT_SETTINGS;
  const { contentLang, ...rest } = saved;
  delete rest.uiLang;
  if (rest.lang) return { ...DEFAULT_SETTINGS, ...rest };
  return { ...DEFAULT_SETTINGS, ...rest, lang: contentLang ?? 'ko', includeOtherLang: false };
}

export interface FeedState {
  ids: string[];
  reasons: Record<string, string>;
  pos: number;
  savedAt: number;
}

interface Schema extends DBSchema {
  progress: { key: string; value: ProgressRecord };
  bookmarks: { key: string; value: BookmarkRecord; indexes: { createdAt: number } };
  kv: { key: string; value: unknown };
}

export const DB_NAME = 'bible-scroll';
const DB_VERSION = 1;
let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  dbp ??= openDB<Schema>(DB_NAME, DB_VERSION, {
    upgrade(d, oldVersion) {
      // Additive migrations only — never drop user stores on upgrade.
      if (oldVersion < 1) {
        d.createObjectStore('progress', { keyPath: 'id' });
        const b = d.createObjectStore('bookmarks', { keyPath: 'id' });
        b.createIndex('createdAt', 'createdAt');
        d.createObjectStore('kv');
      }
    },
  });
  return dbp;
}

/** For tests: close and forget the cached connection. */
export async function resetDbConnection() {
  const p = dbp;
  dbp = null;
  if (p) (await p).close();
}

export async function getAllProgress() {
  return (await db()).getAll('progress');
}
export async function putProgress(r: ProgressRecord) {
  await (await db()).put('progress', r);
}
export async function getAllBookmarks() {
  return (await db()).getAll('bookmarks');
}
export async function putBookmark(b: BookmarkRecord) {
  await (await db()).put('bookmarks', b);
}
export async function deleteBookmark(id: string) {
  await (await db()).delete('bookmarks', id);
}
export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined;
}
export async function kvSet(key: string, value: unknown) {
  await (await db()).put('kv', value, key);
}

/* ---------------- backup ---------------- */

export interface Backup {
  app: 'bible-scroll';
  version: 1;
  exportedAt: string;
  progress: ProgressRecord[];
  bookmarks: BookmarkRecord[];
  kv: Record<string, unknown>;
}

export async function exportBackup(): Promise<Backup> {
  const d = await db();
  const keys = await d.getAllKeys('kv');
  const kv: Record<string, unknown> = {};
  for (const k of keys) kv[k] = await d.get('kv', k);
  return {
    app: 'bible-scroll',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: await d.getAll('progress'),
    bookmarks: await d.getAll('bookmarks'),
    kv,
  };
}

/**
 * Merge a backup into local data. Progress keeps the richer record per id;
 * bookmarks are unioned; settings/feed state from the backup win.
 */
export async function importBackup(data: unknown): Promise<{ progress: number; bookmarks: number }> {
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'bible-scroll' || b.version !== 1 || !Array.isArray(b.progress) || !Array.isArray(b.bookmarks))
    throw new Error('Not a Bible Scroll backup file');
  const d = await db();
  const tx = d.transaction(['progress', 'bookmarks', 'kv'], 'readwrite');
  let p = 0;
  for (const r of b.progress) {
    if (!r || typeof r.id !== 'string') continue;
    const cur = await tx.objectStore('progress').get(r.id);
    const merged: ProgressRecord = cur
      ? {
          ...cur,
          seenCount: Math.max(cur.seenCount, r.seenCount ?? 0),
          firstSeen: Math.min(cur.firstSeen, r.firstSeen ?? cur.firstSeen),
          lastSeen: Math.max(cur.lastSeen, r.lastSeen ?? 0),
          learnedAt: cur.learnedAt ?? r.learnedAt,
          reviewCount: Math.max(cur.reviewCount, r.reviewCount ?? 0),
        }
      : r;
    await tx.objectStore('progress').put(merged);
    p++;
  }
  let n = 0;
  for (const r of b.bookmarks) {
    if (!r || typeof r.id !== 'string') continue;
    await tx.objectStore('bookmarks').put(r);
    n++;
  }
  for (const [k, v] of Object.entries(b.kv ?? {})) await tx.objectStore('kv').put(v, k);
  await tx.done;
  return { progress: p, bookmarks: n };
}
