/**
 * Static content loader. Everything is fetched lazily and memoised:
 *   manifest/index/canon at startup (small), card shards per book on demand,
 *   full entries / notes / Bible text when a card or detail view needs them.
 *
 * Every URL except the manifest carries ?v=<contentVersion>; the service
 * worker caches those URLs CacheFirst, so a content update simply means new URLs.
 */
import type {
  BibleBookText,
  BookMeta,
  CardShardItem,
  ContentEntry,
  IndexItem,
  Manifest,
  SourceDef,
} from '../schema/content';

export const DATA_BASE = `${import.meta.env.BASE_URL}data/`;
let version = '0';
export const contentVersion = () => version;

const memo = new Map<string, Promise<unknown>>();

export function dataUrl(path: string, v = version) {
  return `${DATA_BASE}${path}${v ? `?v=${v}` : ''}`;
}

async function getJson<T>(path: string, opts: { v?: string; optional?: boolean; revalidate?: boolean } = {}): Promise<T> {
  const url = dataUrl(path, opts.v ?? version);
  if (!memo.has(url)) {
    // unversioned files (manifest, private.json) must always be revalidated with the server
    const p = fetch(url, opts.revalidate ? { cache: 'no-cache' } : undefined).then(async (r) => {
      if (!r.ok) {
        if (opts.optional) return null;
        throw new Error(`${r.status} ${path}`);
      }
      return r.json();
    });
    p.catch(() => memo.delete(url));
    memo.set(url, p);
  }
  return memo.get(url) as Promise<T>;
}

export async function loadManifest(): Promise<Manifest> {
  const m = await getJson<Manifest>('manifest.json', { v: '', revalidate: true });
  version = m.contentVersion;
  return m;
}

export interface PrivateTranslations {
  translations: Manifest['translations'];
}
/** Personal-use translations present only in local builds (git-ignored). */
export const loadPrivateTranslations = () =>
  getJson<PrivateTranslations | null>('bible/private.json', { v: '', optional: true, revalidate: true }).catch(() => null);

export const loadIndex = () => getJson<IndexItem[]>('index.json');
export const loadCanon = () => getJson<(BookMeta & { verses: number[] })[]>('canon.json');
export const loadSources = () => getJson<SourceDef[]>('sources.json');
export const loadShard = (shard: string) => getJson<CardShardItem[]>(`cards/${shard}.json`);
export const loadEntry = (id: string) => getJson<ContentEntry>(`entries/${id.replace(':', '__')}.json`);
export const loadNotes = (book: string, chapter: number) =>
  getJson<{ ref: string; text: string }[] | null>(`notes/${book}/${chapter}.json`, { optional: true });
export const loadBible = (translation: string, book: string) =>
  getJson<BibleBookText | null>(`bible/${translation}/${book}.json`, { v: 'b1', optional: true });

/** Card text cache keyed by id (filled from shards). */
const cards = new Map<string, CardShardItem>();
export async function getCards(items: Pick<IndexItem, 'id' | 'shard'>[]): Promise<Map<string, CardShardItem>> {
  const shards = [...new Set(items.filter((i) => !cards.has(i.id)).map((i) => i.shard))];
  await Promise.all(
    shards.map(async (s) => {
      for (const c of await loadShard(s)) cards.set(c.id, c);
    }),
  );
  return cards;
}
export const cachedCard = (id: string) => cards.get(id);

/** All URLs needed for full offline use (used by the download manager). */
export function offlineUrls(index: IndexItem[], canon: BookMeta[], translations: string[]): string[] {
  const urls = new Set<string>();
  for (const s of new Set(index.map((i) => i.shard))) urls.add(dataUrl(`cards/${s}.json`));
  for (const i of index) urls.add(dataUrl(`entries/${i.id.replace(':', '__')}.json`));
  urls.add(dataUrl('sources.json'));
  for (const b of canon) {
    for (const t of translations) urls.add(dataUrl(`bible/${t}/${b.id}.json`, 'b1'));
    for (let c = 1; c <= b.chapters; c++) urls.add(dataUrl(`notes/${b.id}/${c}.json`));
  }
  return [...urls];
}
