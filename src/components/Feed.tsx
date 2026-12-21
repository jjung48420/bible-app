/**
 * Full-screen vertical card feed with scroll snapping.
 * Touch swipe, mouse wheel / trackpad, and keyboard (↑ ↓ j k PageUp PageDown Space,
 * s = save, l = learned, Enter = read more) all move between cards.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { CardShardItem } from '../schema/content';
import { getCards } from '../data/api';
import { useApp } from '../state/app';
import { CardView } from './CardView';
import { pickLang } from '../lib/display';

interface Props {
  ids: string[];
  reasons?: Record<string, string>;
  startIndex?: number;
  onIndexChange?: (i: number) => void;
  onNearEnd?: () => void;
  end?: ReactNode;
  footerNote?: (id: string, i: number) => string | undefined;
  /** Feed is visible (tabs keep it mounted while hidden). */
  visible?: boolean;
}

const SEEN_DWELL_MS = 1500;

export function Feed({ ids, reasons, startIndex = 0, onIndexChange, onNearEnd, end, footerNote, visible = true }: Props) {
  const { indexById, markSeen, toggleBookmark, toggleLearned, openDetail, detail, lang } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [cards, setCards] = useState<Map<string, CardShardItem>>(new Map());
  const [active, setActive] = useState(startIndex);
  const activeRef = useRef(active);
  activeRef.current = active;

  // load card text for a window around the active card
  useEffect(() => {
    const win = ids.slice(Math.max(0, active - 3), active + 8).map((id) => indexById.get(id)).filter((x) => !!x);
    getCards(win).then((m) => setCards(new Map(m)));
  }, [ids, active, indexById]);

  // restore position (instant) on mount / when the list is replaced
  const restored = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || restored.current || !ids.length) return;
    el.scrollTop = startIndex * el.clientHeight;
    restored.current = true;
  }, [ids.length, startIndex]);

  // when a hidden feed becomes visible again, snap back to its card
  useLayoutEffect(() => {
    const el = ref.current;
    if (visible && el && el.clientHeight) el.scrollTop = activeRef.current * el.clientHeight;
  }, [visible]);

  // track the active card
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!el.clientHeight) return;
        const i = Math.round(el.scrollTop / el.clientHeight);
        if (i !== activeRef.current && i >= 0 && i < ids.length + (end ? 1 : 0)) setActive(i);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [ids.length, end]);

  useEffect(() => {
    onIndexChange?.(active);
    if (active >= ids.length - 4) onNearEnd?.();
    const id = ids[active];
    if (!id || !visible) return;
    const timer = setTimeout(() => markSeen(id), SEEN_DWELL_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ids.length, visible]);

  const go = useCallback((delta: number) => {
    const el = ref.current;
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: (activeRef.current + delta) * el.clientHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, []);

  // keyboard navigation (desktop testing)
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (detail.length || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const id = ids[activeRef.current];
      const it = id ? indexById.get(id) : undefined;
      switch (e.key) {
        case 'ArrowDown':
        case 'j':
        case 'PageDown':
        case ' ':
          e.preventDefault();
          go(1);
          break;
        case 'ArrowUp':
        case 'k':
        case 'PageUp':
          e.preventDefault();
          go(-1);
          break;
        case 'Enter':
          if (id && (e.target as HTMLElement)?.tagName !== 'BUTTON') openDetail(id);
          break;
        case 'l':
          if (id) toggleLearned(id);
          break;
        case 's':
          if (id && it) {
            const { value, lang: l } = pickLang(cards.get(id)?.text, lang);
            if (value) toggleBookmark({ id, title: value.title, summary: value.summary, type: it.type, book: it.book, chapter: it.chapter, lang: l ?? lang });
          }
          break;
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [visible, detail.length, ids, indexById, go, openDetail, toggleLearned, toggleBookmark, cards, lang]);

  return (
    <div ref={ref} className="feed" tabIndex={-1} aria-roledescription="feed">
      {ids.map((id, i) => {
        const it = indexById.get(id);
        if (!it) return <div key={id} className="snap" />;
        // render only nearby cards fully; far ones are empty placeholders of the same height
        if (Math.abs(i - active) > 6) return <div key={id} className="snap" aria-hidden="true" />;
        return <CardView key={id} item={it} card={cards.get(id)} reason={reasons?.[id]} footerNote={footerNote?.(id, i)} />;
      })}
      {end && <div className="snap">{end}</div>}
    </div>
  );
}
