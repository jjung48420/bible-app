import { useCallback, useEffect, useRef, useState } from 'react';
import { Feed } from '../components/Feed';
import { useApp } from '../state/app';
import { rankFeed } from '../feed/recommend';
import { kvGet, kvSet, type FeedState } from '../storage/db';

const BATCH = 12;
const KEEP_ON_RESTORE = 60;

export function Discover({ visible }: { visible: boolean }) {
  const { index, progress, bookmarks, settings, available, t } = useApp();
  const [state, setState] = useState<FeedState | null>(null);
  /** The `available` filter the feed was built for; a language change rebuilds the feed. */
  const [builtFor, setBuiltFor] = useState<unknown>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const ctxRef = useRef({ index, progress, bookmarks, settings });
  ctxRef.current = { index, progress, bookmarks, settings };

  const more = useCallback((history: string[]) => {
    const { index, progress, bookmarks, settings } = ctxRef.current;
    return rankFeed(
      {
        items: index,
        progress,
        history,
        bookmarks: new Set(bookmarks.keys()),
        interests: settings.interests,
        lang: settings.lang,
        includeOtherLang: settings.includeOtherLang,
        includeExtracts: settings.includeExtracts,
        now: Date.now(),
      },
      BATCH,
    );
  }, []);

  // restore the previous feed (position preserved across launches)
  useEffect(() => {
    let live = true;
    const show = (s: FeedState) => {
      stateRef.current = s;
      setState(s);
      setBuiltFor(() => available);
    };
    (async () => {
      const saved = stateRef.current ?? (await kvGet<FeedState>('feed'));
      if (!live) return;
      if (saved && saved.ids.length) {
        const start = Math.max(0, saved.ids.length - KEEP_ON_RESTORE);
        const kept = saved.ids.slice(start);
        const ids = kept.filter(available);
        // stay on the same card, or the nearest earlier one that exists in this language
        const pos = Math.max(0, kept.slice(0, saved.pos - start + 1).filter(available).length - 1);
        if (ids.length) {
          show({ ...saved, ids, pos });
          return;
        }
      }
      const picks = more([]);
      show({ ids: picks.map((p) => p.id), reasons: Object.fromEntries(picks.map((p) => [p.id, p.reason])), pos: 0, savedAt: Date.now() });
    })();
    return () => {
      live = false;
    };
  }, [available, more]);

  const persist = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = (s: FeedState) => {
    clearTimeout(persist.current);
    persist.current = setTimeout(() => void kvSet('feed', { ...s, savedAt: Date.now() }), 400);
  };

  const onIndexChange = useCallback((pos: number) => {
    const s = stateRef.current;
    if (!s || s.pos === pos) return;
    const next = { ...s, pos };
    stateRef.current = next;
    save(next);
     
  }, []);

  const loading = useRef(false);
  const onNearEnd = useCallback(() => {
    const s = stateRef.current;
    if (!s || loading.current) return;
    loading.current = true;
    const picks = more(s.ids);
    if (picks.length) {
      const next: FeedState = {
        ...s,
        ids: [...s.ids, ...picks.map((p) => p.id)],
        reasons: { ...s.reasons, ...Object.fromEntries(picks.map((p) => [p.id, p.reason])) },
      };
      setState(next);
      save(next);
    }
    setTimeout(() => (loading.current = false), 300);
     
  }, [more]);

  if (!state || builtFor !== available) return <div className="grid h-full place-items-center text-muted">{t('feed.loading')}</div>;
  if (!state.ids.length) return <div className="grid h-full place-items-center px-10 text-center text-muted">{t('feed.empty')}</div>;
  return (
    <Feed
      key={`${settings.lang}:${settings.includeOtherLang}`}
      ids={state.ids}
      reasons={Object.fromEntries(Object.entries(state.reasons).map(([k, v]) => [k, v === 'seen' ? '' : v]))}
      startIndex={state.pos}
      onIndexChange={onIndexChange}
      onNearEnd={onNearEnd}
      visible={visible}
    />
  );
}
