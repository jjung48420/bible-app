/**
 * App-wide state: static data handles, user data (mirrored from IndexedDB),
 * settings, routing and the detail-sheet stack.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BookMeta, IndexItem, Lang, Manifest } from '../schema/content';
import { STRINGS, type StringKey } from '../i18n/strings';
import { loadCanon, loadIndex, loadManifest, loadPrivateTranslations } from '../data/api';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  deleteBookmark,
  getAllBookmarks,
  getAllProgress,
  kvGet,
  kvSet,
  putBookmark,
  putProgress,
  type BookmarkRecord,
  type ProgressRecord,
  type Settings,
} from '../storage/db';
import { inLanguage, nextReviewAt } from '../feed/recommend';

export type Canon = BookMeta & { verses: number[] };
export type Translation = Manifest['translations'][number];

export interface Route {
  tab: 'discover' | 'explore' | 'learning' | 'saved';
  path: string[]; // e.g. ['book','GEN'] under explore, ['journey','RUT'], ['settings']
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [first, ...rest] = parts;
  if (first === 'explore') return { tab: 'explore', path: rest };
  if (first === 'journey') return { tab: 'explore', path: ['journey', ...rest] };
  if (first === 'learning') return { tab: 'learning', path: rest };
  if (first === 'settings') return { tab: 'learning', path: ['settings'] };
  if (first === 'saved') return { tab: 'saved', path: rest };
  return { tab: 'discover', path: [] };
}

interface AppState {
  ready: boolean;
  error?: string;
  manifest?: Manifest;
  index: IndexItem[];
  indexById: Map<string, IndexItem>;
  canon: Canon[];
  canonById: Map<string, Canon>;
  translations: Translation[];
  /** Bible text in the chosen language; undefined when this build has none. */
  translation?: Translation;
  /** Does this content exist in the chosen language (or did the reader opt in to the other one)? */
  available: (id: string) => boolean;
  settings: Settings;
  updateSettings: (p: Partial<Settings>) => void;
  progress: Map<string, ProgressRecord>;
  markSeen: (id: string) => void;
  toggleLearned: (id: string) => void;
  bookmarks: Map<string, BookmarkRecord>;
  toggleBookmark: (b: Omit<BookmarkRecord, 'createdAt'>) => void;
  removeBookmark: (id: string) => void;
  reloadUserData: () => Promise<void>;
  route: Route;
  navigate: (hash: string) => void;
  detail: string[];
  openDetail: (id: string) => void;
  closeDetail: () => void;
  t: (k: StringKey) => string;
  lang: Lang;
  online: boolean;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const [manifest, setManifest] = useState<Manifest>();
  const [index, setIndex] = useState<IndexItem[]>([]);
  const [canon, setCanon] = useState<Canon[]>([]);
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [progress, setProgress] = useState(new Map<string, ProgressRecord>());
  const [bookmarks, setBookmarks] = useState(new Map<string, BookmarkRecord>());
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [detail, setDetail] = useState<string[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const reloadUserData = useCallback(async () => {
    const [p, b, s] = await Promise.all([getAllProgress(), getAllBookmarks(), kvGet<Settings>('settings')]);
    setProgress(new Map(p.map((r) => [r.id, r])));
    setBookmarks(new Map(b.map((r) => [r.id, r])));
    setSettings(normalizeSettings(s));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const m = await loadManifest();
        const [idx, cn, priv] = await Promise.all([loadIndex(), loadCanon(), loadPrivateTranslations()]);
        await reloadUserData();
        setManifest(m);
        setIndex(idx);
        setCanon(cn);
        setTranslations([...m.translations, ...(priv?.translations ?? [])]);
        setReady(true);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [reloadUserData]);

  // theme + text size side effects
  useEffect(() => {
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#181612' : '#f5f0e6'));
    };
    apply();
    try {
      localStorage.setItem('bs-theme', settings.theme);
    } catch {
      /* private mode */
    }
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    document.documentElement.style.setProperty('--text-scale', String(settings.textScale));
    document.documentElement.lang = settings.lang;
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme, settings.textScale, settings.lang]);

  useEffect(() => {
    const onHash = () => setRoute(parseHash(location.hash));
    const onPop = (e: PopStateEvent) => {
      // the detail sheet pushes a history entry so the system back gesture closes it
      if (!(e.state && e.state.detailDepth)) setDetail([]);
      else setDetail((d) => d.slice(0, e.state.detailDepth));
    };
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener('hashchange', onHash);
    addEventListener('popstate', onPop);
    addEventListener('online', on);
    addEventListener('offline', off);
    return () => {
      removeEventListener('hashchange', onHash);
      removeEventListener('popstate', onPop);
      removeEventListener('online', on);
      removeEventListener('offline', off);
    };
  }, []);

  const updateSettings = useCallback((p: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...p };
      void kvSet('settings', next);
      return next;
    });
  }, []);

  const markSeen = useCallback((id: string) => {
    const now = Date.now();
    const cur = progressRef.current.get(id);
    let rec: ProgressRecord;
    if (!cur) rec = { id, seenCount: 1, firstSeen: now, lastSeen: now, reviewCount: 0 };
    else {
      // a revisit of learned content that was due counts as one spaced review
      const due = cur.learnedAt ? (cur.nextReviewAt ?? nextReviewAt(cur.learnedAt, cur.reviewCount)) : undefined;
      const reviewed = due !== undefined && due <= now;
      rec = {
        ...cur,
        seenCount: cur.seenCount + 1,
        lastSeen: now,
        reviewCount: cur.reviewCount + (reviewed ? 1 : 0),
        nextReviewAt: reviewed && cur.learnedAt ? nextReviewAt(now, cur.reviewCount + 1) : cur.nextReviewAt,
      };
    }
    setProgress((m) => new Map(m).set(id, rec));
    void putProgress(rec);
  }, []);

  const toggleLearned = useCallback((id: string) => {
    const now = Date.now();
    const cur = progressRef.current.get(id) ?? { id, seenCount: 1, firstSeen: now, lastSeen: now, reviewCount: 0 };
    const rec: ProgressRecord = cur.learnedAt
      ? { ...cur, learnedAt: undefined, nextReviewAt: undefined }
      : { ...cur, learnedAt: now, nextReviewAt: nextReviewAt(now, 0) };
    setProgress((m) => new Map(m).set(id, rec));
    void putProgress(rec);
  }, []);

  const toggleBookmark = useCallback((b: Omit<BookmarkRecord, 'createdAt'>) => {
    setBookmarks((m) => {
      const next = new Map(m);
      if (next.has(b.id)) {
        next.delete(b.id);
        void deleteBookmark(b.id);
      } else {
        const rec = { ...b, createdAt: Date.now() };
        next.set(b.id, rec);
        void putBookmark(rec);
      }
      return next;
    });
  }, []);
  const removeBookmark = useCallback((id: string) => {
    setBookmarks((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
    void deleteBookmark(id);
  }, []);

  const navigate = useCallback((hash: string) => {
    if (location.hash !== hash) location.hash = hash;
    setDetail([]);
  }, []);

  const detailRef = useRef(detail);
  detailRef.current = detail;
  const openDetail = useCallback((id: string) => {
    // side effects stay outside the state updater (StrictMode runs updaters twice)
    const next = [...detailRef.current, id];
    detailRef.current = next;
    history.pushState({ detailDepth: next.length }, '');
    setDetail(next);
  }, []);
  const closeDetail = useCallback(() => {
    if (history.state?.detailDepth) history.back();
    else setDetail((d) => d.slice(0, -1));
  }, []);

  const indexById = useMemo(() => new Map(index.map((i) => [i.id, i])), [index]);
  const canonById = useMemo(() => new Map(canon.map((b) => [b.id, b])), [canon]);
  const lang = settings.lang;
  const translation = useMemo(() => {
    const own = translations.filter((x) => x.lang === lang);
    return own.find((x) => x.id === settings.translation) ?? own[0];
  }, [translations, lang, settings.translation]);
  const available = useCallback(
    (id: string) => {
      const it = indexById.get(id);
      return !!it && inLanguage(it, lang, settings.includeOtherLang);
    },
    [indexById, lang, settings.includeOtherLang],
  );
  const t = useCallback((k: StringKey) => STRINGS[lang][k] ?? STRINGS.ko[k] ?? k, [lang]);

  const value = useMemo<AppState>(
    () => ({
      ready,
      error,
      manifest,
      index,
      indexById,
      canon,
      canonById,
      translations,
      translation,
      available,
      settings,
      updateSettings,
      progress,
      markSeen,
      toggleLearned,
      bookmarks,
      toggleBookmark,
      removeBookmark,
      reloadUserData,
      route,
      navigate,
      detail,
      openDetail,
      closeDetail,
      t,
      lang,
      online,
    }),
    [ready, error, manifest, index, indexById, canon, canonById, translations, translation, available, settings, updateSettings, progress, markSeen, toggleLearned, bookmarks, toggleBookmark, removeBookmark, reloadUserData, route, navigate, detail, openDetail, closeDetail, t, lang, online],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export interface JourneyPos {
  /** Index in the full (all-language) sequence; written by older versions only. */
  pos?: number;
  /** Last card per language, since the sequence differs between languages. */
  at?: Partial<Record<Lang, string>>;
  updatedAt: number;
}
/** Journey positions per book (kv 'journeys'). */
export async function getJourneys(): Promise<Record<string, JourneyPos>> {
  return (await kvGet('journeys')) ?? {};
}
export async function setJourneyPos(book: string, id: string, lang: Lang) {
  const j = await getJourneys();
  j[book] = { ...j[book], at: { ...j[book]?.at, [lang]: id }, updatedAt: Date.now() };
  await kvSet('journeys', j);
}
