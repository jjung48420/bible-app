import { useMemo, useState } from 'react';
import type { ContentType } from '../schema/content';
import { useApp } from '../state/app';
import { PageHeader } from './Explore';
import { ListItem, useCardTexts } from '../components/ListItem';
import { IconClose, IconSearch } from '../components/Icons';
import type { StringKey } from '../i18n/strings';

/** Case/space-insensitive match that also works for Korean. */
export function matches(q: string, ...fields: (string | undefined)[]) {
  const n = (s: string) => s.toLowerCase().normalize('NFC').replace(/\s+/g, '');
  const needle = n(q);
  return !needle || fields.some((f) => f && n(f).includes(needle));
}

export function Saved() {
  const { t, lang, bookmarks, indexById, canonById, openDetail, removeBookmark } = useApp();
  const [q, setQ] = useState('');
  const [type, setType] = useState<ContentType | ''>('');
  const [book, setBook] = useState('');

  const all = useMemo(() => [...bookmarks.values()].sort((a, b) => b.createdAt - a.createdAt), [bookmarks]);
  const items = all.filter(
    (b) =>
      (!type || b.type === type) &&
      (!book || b.book === book) &&
      matches(q, b.title, b.summary, b.book ? canonById.get(b.book)?.name.ko : '', b.book ? canonById.get(b.book)?.name.en : ''),
  );
  const index = items.map((b) => indexById.get(b.id));
  const cards = useCardTexts(index);
  const typesPresent = (['book_overview', 'chapter_overview', 'historical_context', 'character', 'location', 'concept'] as ContentType[]).filter((ty) => all.some((b) => b.type === ty));
  const booksPresent = [...new Set(all.map((b) => b.book).filter(Boolean))] as string[];

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={t('saved.title')} />
      <div className="mx-auto max-w-2xl px-5 pb-28">
        {all.length === 0 ? (
          <p className="py-16 text-center text-muted">{t('saved.empty')}</p>
        ) : (
          <>
            <label className="mt-4 flex items-center gap-2 rounded-full bg-paper-2 px-4 py-2.5">
              <IconSearch className="h-4 w-4 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('saved.search')} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" type="search" />
            </label>
            <div className="mt-3 flex gap-2">
              <select value={type} onChange={(e) => setType(e.target.value as ContentType | '')} className="min-w-0 flex-1 rounded-full border border-line bg-paper px-3 py-2 text-sm" aria-label={t('saved.allTypes')}>
                <option value="">{t('saved.allTypes')}</option>
                {typesPresent.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`type.${ty}` as StringKey)}
                  </option>
                ))}
              </select>
              <select value={book} onChange={(e) => setBook(e.target.value)} className="min-w-0 flex-1 rounded-full border border-line bg-paper px-3 py-2 text-sm" aria-label={t('saved.allBooks')}>
                <option value="">{t('saved.allBooks')}</option>
                {booksPresent.map((b) => (
                  <option key={b} value={b}>
                    {canonById.get(b)?.name[lang] ?? b}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-3">
              {items.length === 0 && <p className="py-10 text-center text-muted">{t('saved.noMatch')}</p>}
              {items.map((b, i) => {
                const it = index[i];
                if (!it) return null;
                return (
                  <ListItem
                    key={b.id}
                    item={it}
                    card={cards.get(b.id)}
                    onClick={() => openDetail(b.id)}
                    right={
                      <button type="button" onClick={() => removeBookmark(b.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted active:bg-paper-2" aria-label={t('action.remove')}>
                        <IconClose className="h-4 w-4" />
                      </button>
                    }
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
