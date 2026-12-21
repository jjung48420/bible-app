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
  const { t, lang, index, canonById, navigate } = useApp();
  const b = canonById.get(book);
  const ids = useMemo(() => (b ? journeySequence(book, index, b.chapters) : []), [book, index, b]);
  const [start, setStart] = useState<number | null>(null);
  const [pos, setPos] = useState(0);
  const { learned } = useBookProgress();

  useEffect(() => {
    getJourneys().then((j) => {
      const p = Math.min(j[book]?.pos ?? 0, Math.max(0, ids.length - 1));
      setStart(p);
      setPos(p);
    });
  }, [book, ids.length]);

  if (!b || start === null) return null;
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
          key={book}
          ids={ids}
          startIndex={start}
          onIndexChange={(i) => {
            setPos(i);
            if (i < ids.length) void setJourneyPos(book, i);
          }}
          end={
            <div className="grid h-full place-items-center px-8 text-center">
              <div>
                <p className="serif text-2xl font-semibold">{t('feed.endJourney')}</p>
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
