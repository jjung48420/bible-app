import { useEffect, useState } from 'react';
import type { CardShardItem, IndexItem } from '../schema/content';
import { getCards } from '../data/api';
import { useApp } from '../state/app';
import { pickLang, placeLabel } from '../lib/display';
import { TYPE_COLOR } from './CardView';
import { IconCheck, IconChevron } from './Icons';
import type { StringKey } from '../i18n/strings';

/** Load card text for a list of index items (by shard). */
export function useCardTexts(items: (IndexItem | undefined)[]) {
  const [cards, setCards] = useState<Map<string, CardShardItem>>(new Map());
  const key = items.map((i) => i?.id).join('|');
  useEffect(() => {
    let live = true;
    const list = items.filter((x): x is IndexItem => !!x);
    if (list.length) getCards(list).then((m) => live && setCards(new Map(m)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return cards;
}

export function ListItem({ item, card, onClick, showSummary = true, right }: { item: IndexItem; card?: CardShardItem; onClick: () => void; showSummary?: boolean; right?: React.ReactNode }) {
  const { lang, t, canonById, progress } = useApp();
  const { value, lang: shown } = pickLang(card?.text, lang);
  const place = placeLabel(item, shown ?? lang, canonById);
  const learned = !!progress.get(item.id)?.learnedAt;
  return (
    <div className="flex items-center gap-2 border-b border-line last:border-b-0">
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-start gap-3 py-3.5 text-left active:opacity-70">
        <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${TYPE_COLOR[item.type]}`} />
        <span className="min-w-0 flex-1" lang={shown}>
          <span className="block text-[0.7rem] uppercase tracking-[0.1em] text-muted">
            {t(`type.${item.type}` as StringKey)}
            {place && item.type !== 'book_overview' ? ` · ${place}` : ''}
            {shown && shown !== lang && <span className="ml-1.5 rounded border border-line px-1 font-semibold">{shown.toUpperCase()}</span>}
          </span>
          <span className="serif mt-0.5 block text-[1.05rem] leading-snug font-semibold text-ink">{value?.title ?? '…'}</span>
          {showSummary && value?.summary && <span className="mt-1 line-clamp-2 block text-sm leading-6 text-ink-2">{value.summary}</span>}
        </span>
        {learned && <IconCheck filled className="mt-1 h-4 w-4 shrink-0 text-sage" />}
        {!right && <IconChevron className="mt-1 h-4 w-4 shrink-0 text-muted" />}
      </button>
      {right}
    </div>
  );
}
