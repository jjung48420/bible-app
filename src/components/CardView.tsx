import { memo } from 'react';
import type { CardShardItem, ContentType, IndexItem } from '../schema/content';
import { useApp } from '../state/app';
import { pickLang, placeLabel } from '../lib/display';
import { VerseQuote } from './VerseText';
import { IconBookmark, IconCheck, IconExpand, IconLink } from './Icons';
import type { StringKey } from '../i18n/strings';

export const TYPE_COLOR: Record<ContentType, string> = {
  book_overview: 'bg-accent',
  chapter_overview: 'bg-ink',
  historical_context: 'bg-sky',
  character: 'bg-plum',
  location: 'bg-sage',
  concept: 'bg-sage',
};

export function StatusBadge({ item, shownLang }: { item: IndexItem; shownLang?: string }) {
  const { t, lang } = useApp();
  const origin = item.origins[(shownLang ?? lang) as 'ko' | 'en'];
  let key: StringKey | null = null;
  if (item.status === 'verified' || item.status === 'published') key = `badge.${item.status}`;
  else if (origin === 'source_extract') key = 'badge.extract';
  else if (origin === 'source_translation') key = 'badge.translation';
  else if (origin === 'authored' || origin === 'translated') key = 'badge.ai';
  return (
    <span className="inline-flex items-center gap-1">
      {shownLang && shownLang !== lang && (
        <span className="rounded border border-line px-1 py-px text-[0.62rem] font-semibold tracking-wider text-muted">{t('badge.englishOnly')}</span>
      )}
      {key && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[0.68rem] font-medium normal-case tracking-normal text-muted">{t(key)}</span>}
    </span>
  );
}

interface Props {
  item: IndexItem;
  card?: CardShardItem;
  reason?: string;
  footerNote?: string;
}

function CardViewImpl({ item, card, reason, footerNote }: Props) {
  const { t, lang, canonById, bookmarks, progress, toggleBookmark, toggleLearned, openDetail } = useApp();
  const { value: text, lang: shown } = pickLang(card?.text, lang);
  const place = placeLabel(item, shown ?? lang, canonById);
  const saved = bookmarks.has(item.id);
  const learned = !!progress.get(item.id)?.learnedAt;
  const typeLabel = t(`type.${item.type}` as StringKey);

  const onSave = () =>
    text &&
    toggleBookmark({ id: item.id, title: text.title, summary: text.summary, type: item.type, book: item.book, chapter: item.chapter, lang: shown ?? lang });

  return (
    <article className="snap relative flex flex-col px-6" aria-label={text?.title} data-id={item.id}>
      <div className="mx-auto flex h-full w-full max-w-xl flex-col safe-top">
        <header className="flex items-center gap-2 pt-4 text-[0.72rem] font-medium uppercase tracking-[0.12em] text-muted">
          <span className={`h-2 w-2 rounded-full ${TYPE_COLOR[item.type]}`} />
          <span className="truncate">
            {typeLabel}
            {place && item.type !== 'book_overview' ? ` · ${place}` : ''}
          </span>
          {reason && <span className="ml-auto shrink-0 normal-case tracking-normal">{t(`reason.${reason}` as StringKey)}</span>}
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-center py-5" lang={shown}>
          {!text ? (
            <div className="space-y-4" aria-busy="true">
              <div className="h-9 w-2/3 rounded bg-paper-2" />
              <div className="h-4 w-full rounded bg-paper-2" />
              <div className="h-4 w-5/6 rounded bg-paper-2" />
            </div>
          ) : (
            <>
              <h2 className="serif shrink-0 text-balance text-[1.85rem] leading-[1.25] font-semibold tracking-[-0.01em] text-ink [@media(max-height:640px)]:text-[1.55rem]">
                {text.title}
              </h2>
              <p className="mt-5 line-clamp-[9] shrink-0 text-[1.05rem] leading-[1.8] text-ink-2 [@media(max-height:700px)]:line-clamp-6 [@media(max-height:600px)]:line-clamp-4">
                {text.summary}
              </p>
              {text.verse && (
                <div className="mt-7 min-h-0 shrink [@media(max-height:680px)]:hidden">
                  <VerseQuote refStr={text.verse} max={2} clampLines={4} />
                </div>
              )}
              <div className="mt-5 shrink-0">
                <StatusBadge item={item} shownLang={shown} />
              </div>
            </>
          )}
        </div>

        <footer className="pb-3">
          {footerNote && <p className="mb-2 text-center text-xs text-muted">{footerNote}</p>}
          <div className="flex items-stretch justify-between gap-1 border-t border-line pt-2">
            <ActionButton label={saved ? t('action.saved') : t('action.save')} active={saved} onClick={onSave}>
              <IconBookmark filled={saved} />
            </ActionButton>
            <ActionButton label={learned ? t('action.learned') : t('action.markLearned')} active={learned} onClick={() => toggleLearned(item.id)}>
              <IconCheck filled={learned} />
            </ActionButton>
            <ActionButton label={t('action.related')} onClick={() => openDetail(`${item.id}#related`)}>
              <IconLink />
            </ActionButton>
            <ActionButton label={t('action.more')} primary onClick={() => openDetail(item.id)}>
              <IconExpand />
            </ActionButton>
          </div>
        </footer>
      </div>
    </article>
  );
}

export const CardView = memo(CardViewImpl);

function ActionButton({ label, onClick, children, active, primary }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.7rem] transition-colors active:bg-paper-2 ${
        active ? 'text-accent' : primary ? 'text-ink' : 'text-muted'
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
