import { useEffect, useMemo, useState } from 'react';
import { useApp, getJourneys, type JourneyPos } from '../state/app';
import { PageHeader, useBookProgress } from './Explore';
import { LangSwitch } from '../components/LangSwitch';
import { ListItem, useCardTexts } from '../components/ListItem';
import { IconSettings } from '../components/Icons';
import { Settings } from './Settings';

export function Learning() {
  const { route } = useApp();
  if (route.path[0] === 'settings') return <Settings />;
  return <LearningHome />;
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-paper-2 px-4 py-4">
      <div className="serif text-[1.9rem] leading-none font-semibold text-ink">{value}</div>
      <div className="mt-1.5 text-xs text-muted">
        {label}
        {sub && <span className="text-muted/80"> · {sub}</span>}
      </div>
    </div>
  );
}

function LearningHome() {
  const { t, lang, progress, canon, canonById, indexById, available, navigate, openDetail } = useApp();
  const { learned, total } = useBookProgress();
  const [journeys, setJourneys] = useState<Record<string, JourneyPos>>({});
  useEffect(() => {
    getJourneys().then(setJourneys);
  }, []);

  const stats = useMemo(() => {
    let seen = 0, learnedCards = 0, chapters = 0, books = 0;
    for (const p of progress.values()) {
      seen++;
      if (p.learnedAt) {
        learnedCards++;
        if (p.id.startsWith('chapter:')) chapters++;
        if (p.id.startsWith('book:')) books++;
      }
    }
    return { seen, learnedCards, chapters, books };
  }, [progress]);

  const recent = useMemo(
    () => [...progress.values()].filter((p) => available(p.id)).sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 12).map((p) => indexById.get(p.id)).filter((x) => !!x),
    [progress, indexById, available],
  );
  const cards = useCardTexts(recent);
  const activeJourneys = Object.entries(journeys).sort((a, b) => b[1].updatedAt - a[1].updatedAt).filter(([b]) => canonById.has(b));
  const booksWithProgress = canon.filter((b) => learned.get(b.id));

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader
        title={t('learning.title')}
        right={
          <>
          <LangSwitch />
          <button type="button" onClick={() => navigate('#/settings')} className="flex h-10 w-10 items-center justify-center rounded-full text-muted active:bg-paper-2" aria-label={t('settings.title')}>
            <IconSettings />
          </button>
          </>
        }
      />
      <div className="mx-auto max-w-2xl px-5 pb-28">
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Stat label={t('learning.learned')} value={stats.learnedCards} />
          <Stat label={t('learning.seen')} value={stats.seen} />
          <Stat label={t('learning.chapters')} value={stats.chapters} sub={`${((stats.chapters / Math.max(total, 1)) * 100).toFixed(1)}% / ${total}`} />
          <Stat label={t('learning.books')} value={stats.books} sub="/ 66" />
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">{t('learning.note')}</p>

        {activeJourneys.length > 0 && (
          <section className="mt-9">
            <h2 className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('learning.journeys')}</h2>
            <div className="space-y-2">
              {activeJourneys.slice(0, 6).map(([book]) => {
                const b = canonById.get(book)!;
                const n = learned.get(book) ?? 0;
                return (
                  <button key={book} type="button" onClick={() => navigate(`#/journey/${book}`)} className="flex w-full items-center gap-4 rounded-2xl border border-line px-4 py-3 text-left active:bg-paper-2">
                    <span className="serif flex-1 font-semibold">{b.name[lang]}</span>
                    <span className="h-1.5 w-24 rounded bg-line">
                      <span className="block h-full rounded bg-sage" style={{ width: `${(n / b.chapters) * 100}%` }} />
                    </span>
                    <span className="w-14 text-right text-xs text-muted">
                      {n}/{b.chapters}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {booksWithProgress.length > 0 && (
          <section className="mt-9">
            <h2 className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('learning.byBook')}</h2>
            <div className="space-y-2.5">
              {booksWithProgress.map((b) => {
                const n = learned.get(b.id) ?? 0;
                return (
                  <button key={b.id} type="button" onClick={() => navigate(`#/explore/book/${b.id}`)} className="flex w-full items-center gap-3 text-left">
                    <span className="w-24 shrink-0 truncate text-sm text-ink">{b.name[lang]}</span>
                    <span className="h-1.5 flex-1 rounded bg-line">
                      <span className="block h-full rounded bg-sage" style={{ width: `${(n / b.chapters) * 100}%` }} />
                    </span>
                    <span className="w-12 text-right text-xs text-muted">
                      {n}/{b.chapters}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="mt-9">
          <h2 className="mb-1 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('learning.recent')}</h2>
          {recent.length === 0 && <p className="py-6 text-sm text-muted">{t('learning.none')}</p>}
          {recent.map((it) => (
            <ListItem key={it.id} item={it} card={cards.get(it.id)} onClick={() => openDetail(it.id)} showSummary={false} />
          ))}
        </section>
      </div>
    </div>
  );
}
