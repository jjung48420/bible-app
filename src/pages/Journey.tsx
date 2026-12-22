/**
 * Book Journey: book overview → historical background → chapter 1 … n,
 * in the same swipe feed. Position is remembered per book.
 */
import { useEffect, useMemo, useState } from 'react';
import { Feed } from '../components/Feed';
import { useApp, getJourneys, setJourneyPos } from '../state/app';
import { journeySequence } from '../feed/recommend';
import { IconBack } from '../components/Icons';
import { useBookProgress } from './Explore';

export function Journey({ book }: { book: string }) {
  const { t, lang, index, available, canonById, navigate } = useApp();
  const b = canonById.get(book);
  const all = useMemo(() => (b ? journeySequence(book, index, b.chapters) : []), [book, index, b]);
  const ids = useMemo(() => all.filter(available), [all, available]);
  // `ids` is kept with the start position so a language change never shows a stale one
  const [start, setStart] = useState<{ ids: string[]; pos: number } | null>(null);
  const [pos, setPos] = useState(0);
  const { learned } = useBookProgress();

  useEffect(() => {
    let live = true;
    getJourneys().then((j) => {
      if (!live) return;
      const s = j[book];
      const last = s?.at?.[lang] ?? (s?.at ? Object.values(s.at)[0] : all[s?.pos ?? 0]);
      const p = Math.max(0, ids.indexOf(last ?? ''));
      setStart({ ids, pos: p });
      setPos(p);
    });
    return () => {
      live = false;
    };
  }, [book, lang, all, ids]);

  if (!b || start?.ids !== ids) return null;
  const complete = ids.filter((id) => id.startsWith('chapter:')).length >= b.chapters;
  const done = learned.get(book) ?? 0;
  const currentId = ids[pos];
  const chapter = currentId?.startsWith('chapter:') ? Number(currentId.split('.').pop()) : null;

  return (
    <div className="relative h-full">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 safe-top">
        <div className="pointer-events-auto mx-auto flex max-w-xl items-center gap-2 px-3">
          <button type="button" onClick={() => navigate(`#/explore/book/${book}`)} className="flex h-9 w-9 items-center justify-center rounded-full bg-paper-2/90 backdrop-blur active:opacity-70" aria-label={t('action.back')}>
            <IconBack className="h-4 w-4" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-paper-2/90 px-3.5 py-1.5 text-xs backdrop-blur">
            <span className="truncate font-semibold text-ink">
              {t('journey.title')} · {b.name[lang]}
            </span>
            <span className="ml-auto shrink-0 text-muted">
              {chapter ? `${chapter} / ${b.chapters}` : ''} · ✓ {done}
            </span>
          </div>
        </div>
        <div className="mx-auto mt-2 h-0.5 max-w-xl px-5">
          <div className="h-full rounded bg-line">
            <div className="h-full rounded bg-accent transition-[width]" style={{ width: `${((pos + 1) / Math.max(ids.length, 1)) * 100}%` }} />
          </div>
        </div>
      </div>
      <div className="h-full pt-[calc(env(safe-area-inset-top)+3.25rem)]">
        <Feed
          key={`${book}:${lang}:${ids.length}`}
          ids={ids}
          startIndex={start.pos}
          onIndexChange={(i) => {
            setPos(i);
            if (i < ids.length) void setJourneyPos(book, ids[i], lang);
          }}
          end={
            <div className="grid h-full place-items-center px-8 text-center">
              <div>
                <p className="serif text-2xl font-semibold">{complete ? t('feed.endJourney') : t('journey.partial')}</p>
                <p className="mt-2 text-muted">
                  {t('journey.progress')} {done} / {b.chapters}
                </p>
                <button type="button" onClick={() => navigate('#/explore')} className="mt-6 rounded-full border border-line px-5 py-2 text-sm">
                  {t('explore.title')}
                </button>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
