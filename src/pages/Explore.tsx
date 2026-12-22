import { useMemo, useState } from 'react';
import type { ContentType, IndexItem } from '../schema/content';
import { DIVISIONS } from '../lib/canon';
import { useApp, type Canon } from '../state/app';
import { eligible } from '../feed/recommend';
import { LangSwitch } from '../components/LangSwitch';
import { pickLang } from '../lib/display';
import { tagLabel } from '../i18n/tags';
import { ListItem, useCardTexts } from '../components/ListItem';
import { IconBack, IconRoute } from '../components/Icons';
import { Journey } from './Journey';
import type { StringKey } from '../i18n/strings';

export function PageHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  const { t } = useApp();
  return (
    <header className="safe-top sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 pb-3">
        {onBack && (
          <button type="button" onClick={onBack} className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full active:bg-paper-2" aria-label={t('action.back')}>
            <IconBack />
          </button>
        )}
        <h1 className="serif min-w-0 flex-1 truncate text-[1.5rem] font-semibold">{title}</h1>
        {right}
      </div>
    </header>
  );
}

/** chapters learned per book */
export function useBookProgress() {
  const { progress, canon } = useApp();
  return useMemo(() => {
    const m = new Map<string, number>();
    for (const p of progress.values()) {
      if (!p.learnedAt || !p.id.startsWith('chapter:')) continue;
      const book = p.id.slice(8).split('.')[0];
      m.set(book, (m.get(book) ?? 0) + 1);
    }
    return { learned: m, total: canon.reduce((s, b) => s + b.chapters, 0) };
  }, [progress, canon]);
}

export function Explore() {
  const { route } = useApp();
  const [sub, arg] = route.path;
  if (sub === 'journey' && arg) return <Journey book={arg} />;
  if (sub === 'book' && arg) return <BookPage book={arg} />;
  if (sub === 'type' && arg) return <TypeList type={arg as ContentType} />;
  if (sub === 'tag' && arg) return <TagList tag={arg} />;
  return <ExploreHome />;
}

function ExploreHome() {
  const { t, canon, index, settings, navigate, lang } = useApp();
  const [testament, setTestament] = useState<'OT' | 'NT'>('OT');
  const { learned } = useBookProgress();
  const visible = index.filter((i) => eligible(i, { lang: settings.lang, includeOtherLang: settings.includeOtherLang, includeExtracts: settings.includeExtracts }));
  const authoredChapters = new Set(visible.filter((i) => i.type === 'chapter_overview' && Object.values(i.origins).some((o) => o === 'authored' || o === 'translated')).map((i) => i.book));
  const typeCounts = new Map<ContentType, number>();
  for (const i of visible) if (i.type !== 'book_overview' && i.type !== 'chapter_overview') typeCounts.set(i.type, (typeCounts.get(i.type) ?? 0) + 1);
  const tagCounts = new Map<string, number>();
  for (const i of visible) for (const tag of i.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  const tags = [...tagCounts.entries()].filter(([tag, n]) => n >= 2 && !['old-testament', 'new-testament', 'theme', 'people', 'history', 'places', 'groups-and-ideas'].includes(tag)).sort((a, b) => b[1] - a[1]).slice(0, 40);

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={t('explore.title')} right={<LangSwitch />} />
      <div className="mx-auto max-w-2xl px-4 pb-28">
        <div className="mt-4 inline-flex rounded-full bg-paper-2 p-1" role="tablist">
          {(['OT', 'NT'] as const).map((x) => (
            <button key={x} role="tab" aria-selected={testament === x} type="button" onClick={() => setTestament(x)} className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${testament === x ? 'bg-paper text-ink shadow-sm' : 'text-muted'}`}>
              {x === 'OT' ? t('explore.ot') : t('explore.nt')}
            </button>
          ))}
        </div>

        {DIVISIONS.map((d) => {
          const books = canon.filter((b) => b.testament === testament && b.division === d.id);
          if (!books.length) return null;
          return (
            <section key={d.id} className="mt-7">
              <h2 className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{d[lang]}</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {books.map((b) => (
                  <BookTile key={b.id} book={b} learned={learned.get(b.id) ?? 0} hasCommentary={authoredChapters.has(b.id)} onClick={() => navigate(`#/explore/book/${b.id}`)} />
                ))}
              </div>
            </section>
          );
        })}

        {typeCounts.size > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('explore.topics')}</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {(['historical_context', 'character', 'location', 'concept'] as ContentType[]).map(
                (ty) =>
                  typeCounts.get(ty) && (
                    <button key={ty} type="button" onClick={() => navigate(`#/explore/type/${ty}`)} className="rounded-2xl border border-line px-4 py-4 text-left active:bg-paper-2">
                      <span className="block font-semibold text-ink">{t(`type.${ty}` as StringKey)}</span>
                      <span className="text-sm text-muted">
                        {typeCounts.get(ty)} {t('explore.items')}
                      </span>
                    </button>
                  ),
              )}
            </div>
          </section>
        )}

        {tags.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('explore.tags')}</h2>
            <div className="flex flex-wrap gap-2">
              {tags.map(([tag, n]) => (
                <button key={tag} type="button" onClick={() => navigate(`#/explore/tag/${tag}`)} className="rounded-full border border-line px-3 py-1.5 text-sm text-ink-2 active:bg-paper-2">
                  #{tagLabel(tag, lang)} <span className="text-muted">{n}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function BookTile({ book, learned, hasCommentary, onClick }: { book: Canon; learned: number; hasCommentary: boolean; onClick: () => void }) {
  const { lang, t } = useApp();
  const pct = learned / book.chapters;
  return (
    <button type="button" onClick={onClick} className="relative overflow-hidden rounded-2xl bg-paper-2 px-4 py-3.5 text-left active:opacity-80">
      <span className="serif block text-[1.05rem] font-semibold text-ink">{book.name[lang]}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
        {book.chapters}
        {lang === 'ko' ? t('common.chapterSuffix') : ` ${t('explore.chapters')}`}
        {hasCommentary && <span className="h-1.5 w-1.5 rounded-full bg-accent" title={t('explore.authored')} />}
      </span>
      {learned > 0 && <span className="absolute inset-x-0 bottom-0 h-1 bg-line"><span className="block h-full bg-sage" style={{ width: `${pct * 100}%` }} /></span>}
    </button>
  );
}

function BookPage({ book }: { book: string }) {
  const { t, lang, canonById, indexById, available, navigate, openDetail, progress } = useApp();
  const b = canonById.get(book);
  const overview = indexById.get(`book:${book}`);
  const cards = useCardTexts([overview]);
  const { learned } = useBookProgress();
  if (!b) return null;
  const ovText = overview && available(overview.id) ? pickLang(cards.get(overview.id)?.text, lang).value : undefined;
  const partial = Array.from({ length: b.chapters }, (_, i) => `chapter:${book}.${i + 1}`).some((id) => !available(id));
  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={b.name[lang]} onBack={() => navigate('#/explore')} />
      <div className="mx-auto max-w-2xl px-5 pb-28">
        {ovText && (
          <button type="button" onClick={() => openDetail(`book:${book}`)} className="mt-5 block text-left">
            <span className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('type.book_overview')}</span>
            <span className="mt-2 line-clamp-5 block text-[1.02rem] leading-[1.8] text-ink-2">{ovText.summary}</span>
            <span className="mt-2 block text-sm font-medium text-accent">{t('action.more')} →</span>
          </button>
        )}
        <button type="button" onClick={() => navigate(`#/journey/${book}`)} className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-medium text-paper active:opacity-80">
          <IconRoute className="h-5 w-5" />
          {(learned.get(book) ?? 0) > 0 ? t('action.continueJourney') : t('action.startJourney')}
        </button>
        <p className="mt-3 text-center text-sm text-muted">
          {t('journey.progress')} {learned.get(book) ?? 0} / {b.chapters}
        </p>

        <h2 className="mt-8 mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{t('journey.chapterList')}</h2>
        {partial && <p className="mb-3 text-xs leading-5 text-muted">{t('explore.partial')}</p>}
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
          {Array.from({ length: b.chapters }, (_, i) => i + 1).map((c) => {
            const id = `chapter:${book}.${c}`;
            const it = indexById.get(id);
            const isLearned = !!progress.get(id)?.learnedAt;
            const authored = it && Object.values(it.origins).some((o) => o === 'authored' || o === 'translated');
            return (
              <button
                key={c}
                type="button"
                disabled={!available(id)}
                onClick={() => openDetail(id)}
                className={`relative aspect-square rounded-xl text-sm font-medium transition active:scale-95 disabled:opacity-30 ${isLearned ? 'bg-sage text-paper' : 'bg-paper-2 text-ink'}`}
                aria-label={`${c}${isLearned ? ' ✓' : ''}`}
              >
                {c}
                {authored && <span className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${isLearned ? 'bg-paper' : 'bg-accent'}`} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FilteredList({ title, items, back }: { title: string; items: IndexItem[]; back: string }) {
  const { navigate, openDetail } = useApp();
  const [limit, setLimit] = useState(40);
  const shown = items.slice(0, limit);
  const cards = useCardTexts(shown);
  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={title} onBack={() => navigate(back)} />
      <div className="mx-auto max-w-2xl px-5 pb-28">
        {shown.map((it) => (
          <ListItem key={it.id} item={it} card={cards.get(it.id)} onClick={() => openDetail(it.id)} />
        ))}
        {items.length > limit && (
          <button type="button" onClick={() => setLimit((l) => l + 40)} className="mt-4 w-full rounded-full border border-line py-2.5 text-sm text-ink-2">
            +{items.length - limit}
          </button>
        )}
      </div>
    </div>
  );
}

function useVisible() {
  const { index, settings } = useApp();
  return index.filter((i) => eligible(i, { lang: settings.lang, includeOtherLang: settings.includeOtherLang, includeExtracts: settings.includeExtracts }));
}

function TypeList({ type }: { type: ContentType }) {
  const { t } = useApp();
  const items = useVisible()
    .filter((i) => i.type === type)
    .sort((a, b) => Number(Object.values(b.origins).includes('authored')) - Number(Object.values(a.origins).includes('authored')) || (a.order ?? 0) - (b.order ?? 0));
  return <FilteredList title={t(`type.${type}` as StringKey)} items={items} back="#/explore" />;
}

function TagList({ tag }: { tag: string }) {
  const { lang } = useApp();
  const items = useVisible().filter((i) => i.tags.includes(tag));
  return <FilteredList title={`#${tagLabel(tag, lang)}`} items={items} back="#/explore" />;
}
