/**
 * Scripture rendered straight from the translation files — never from
 * commentary — so quotations are always exact.
 */
import { useEffect, useState } from 'react';
import type { BibleBookText, Lang } from '../schema/content';
import { loadBible } from '../data/api';
import { formatRef, parseRef, verseSpanInChapter } from '../lib/refs';
import { useApp } from '../state/app';

export function useBible(translation: string, book?: string) {
  const [data, setData] = useState<BibleBookText | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    if (book) loadBible(translation, book).then((d) => live && setData(d)).catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [translation, book]);
  return data;
}

export function versesFor(text: BibleBookText | null, ref: string, max = 99) {
  const p = parseRef(ref);
  if (!text || !p) return [];
  const out: { c: number; n: number; label: string; t: string }[] = [];
  const endC = p.endChapter ?? p.chapter;
  for (let c = p.chapter; c <= endC; c++) {
    const ch = text.chapters[c - 1];
    if (!ch) continue;
    const last = ch.verses[ch.verses.length - 1]?.n ?? 0;
    const span = verseSpanInChapter(p, c, last);
    if (!span) continue;
    for (const v of ch.verses) if (v.n >= span[0] && v.n <= span[1]) out.push({ c, ...v });
  }
  return out.slice(0, max);
}

export function VerseQuote({ refStr, max = 3, compact = false, lang, clampLines }: { refStr: string; max?: number; compact?: boolean; lang?: Lang; clampLines?: number }) {
  const { translation: tr, lang: appLang, canonById } = useApp();
  const p = parseRef(refStr);
  const data = useBible(tr?.id ?? '', tr && p?.book);
  const verses = versesFor(data, refStr, max + 1);
  if (!p) return null;
  const labelLang = lang ?? tr?.lang ?? appLang;
  const label = formatRef(refStr, labelLang, canonById.get(p.book));
  // no Bible text in this language (e.g. NKJV is never published): show the reference, not another language
  if (!tr) return <p className={`text-sm text-muted ${compact ? '' : 'border-l-2 border-accent/50 pl-4'}`}>{label}</p>;
  const more = verses.length > max;
  return (
    <figure className={compact ? '' : 'border-l-2 border-accent/50 pl-4'} lang={tr.lang}>
      <blockquote
        className={`serif text-ink-2 ${compact ? 'text-[0.95rem] leading-7' : 'text-[1.02rem] leading-8'} ${clampLines ? 'overflow-hidden' : ''}`}
        style={clampLines ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: clampLines } : undefined}
      >
        {!data && <span className="text-muted">…</span>}
        {verses.slice(0, max).map((v, i) => (
          <span key={`${v.c}.${v.n}`}>
            {(verses.length > 1 || i > 0) && <sup className="mr-0.5 font-sans text-[0.65em] text-muted">{v.label}</sup>}
            {v.t}{' '}
          </span>
        ))}
        {more && <span className="text-muted">…</span>}
      </blockquote>
      <figcaption className="mt-1.5 text-xs tracking-wide text-muted">
        {label} · {tr.name}
      </figcaption>
    </figure>
  );
}
