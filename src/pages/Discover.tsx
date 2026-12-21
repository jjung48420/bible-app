import { useCallback, useEffect, useRef, useState } from 'react';
import { Feed } from '../components/Feed';
import { useApp } from '../state/app';
import { rankFeed } from '../feed/recommend';
import { kvGet, kvSet, type FeedState } from '../storage/db';

const BATCH = 12;
const KEEP_ON_RESTORE = 60;

export function Discover({ visible }: { visible: boolean }) {
  const { index, progress, bookmarks, settings, t } = useApp();
  const [state, setState] = useState<FeedState | null>(null);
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
        lang: settings.contentLang,
        includeOtherLang: settings.includeOtherLang,
        includeExtracts: settings.includeExtracts,
        now: Date.now(),
      },
      BATCH,
    );
  }, []);

  // restore the previous feed (position preserved across launches)
  useEffect(() => {
    (async () => {
      const saved = await kvGet<FeedState>('feed');
      const known = new Set(index.map((i) => i.id));
      if (saved && saved.ids.length) {
        const start = Math.max(0, saved.ids.length - KEEP_ON_RESTORE);
        const ids = saved.ids.slice(start).filter((id) => known.has(id));
        const pos = Math.min(Math.max(0, saved.pos - start), Math.max(0, ids.length - 1));
        if (ids.length) {
          setState({ ...saved, ids, pos });
          return;
        }
      }
      const picks = more([]);
      setState({ ids: picks.map((p) => p.id), reasons: Object.fromEntries(picks.map((p) => [p.id, p.reason])), pos: 0, savedAt: Date.now() });
    })();
  }, [index, more]);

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

  if (!state) return <div className="grid h-full place-items-center text-muted">{t('feed.loading')}</div>;
  if (!state.ids.length) return <div className="grid h-full place-items-center px-10 text-center text-muted">{t('feed.empty')}</div>;
  return (
    <Feed
      ids={state.ids}
      reasons={Object.fromEntries(Object.entries(state.reasons).map(([k, v]) => [k, v === 'seen' ? '' : v]))}
      startIndex={state.pos}
      onIndexChange={onIndexChange}
      onNearEnd={onNearEnd}
      visible={visible}
    />
  );
}
