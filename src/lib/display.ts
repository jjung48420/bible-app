import type { BookMeta, IndexItem, Lang } from '../schema/content';
import { formatRef } from './refs';

/** Pick the localized variant: preferred language first, else any available. */
export function pickLang<T>(text: Partial<Record<Lang, T>> | undefined, lang: Lang): { value?: T; lang?: Lang } {
  if (!text) return {};
  if (text[lang]) return { value: text[lang], lang };
  const other = (Object.keys(text) as Lang[]).find((l) => text[l]);
  return other ? { value: text[other], lang: other } : {};
}

/** Short location label for a card: "룻기 1장" / "Ruth 1" / book name. */
export function placeLabel(item: Pick<IndexItem, 'type' | 'book' | 'chapter'>, lang: Lang, books: Map<string, BookMeta>): string | undefined {
  if (!item.book) return undefined;
  const b = books.get(item.book);
  if (!b) return undefined;
  if (item.type === 'chapter_overview' && item.chapter) return formatRef(`${b.id}.${item.chapter}`, lang, b);
  if (item.type === 'book_overview') return b.name[lang];
  return undefined;
}
