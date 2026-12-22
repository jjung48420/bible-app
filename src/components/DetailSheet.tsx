/**
 * Detail view ("read more"). Opens over the feed without unmounting it, so the
 * feed position is preserved. Supports a stack: related items open on top and
 * the back gesture/button returns to the previous one.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ContentEntry, Lang, LocalizedText, Section, SectionKind, SourceDef } from '../schema/content';
import { loadEntry, loadNotes, loadSources } from '../data/api';
import { useApp } from '../state/app';
import { pickLang, placeLabel } from '../lib/display';
import { formatRef, parseRef } from '../lib/refs';
import { Markup } from './Markup';
import { VerseQuote, useBible } from './VerseText';
import { ListItem, useCardTexts } from './ListItem';
import { StatusBadge } from './CardView';
import { IconBack, IconBookmark, IconCheck, IconChevron, IconClose, IconRoute } from './Icons';
import type { StringKey } from '../i18n/strings';

const KIND_LABEL: Record<Lang, Partial<Record<SectionKind, string>>> = {
  ko: {
    overview: '개요', context: '앞선 이야기', summary: '내용', background: '역사적 배경', culture: '문화와 관습',
    people_places: '인물과 장소', message: '메시지', significance: '의미', connections: '성경의 연결',
    setting: '배경', authorship: '저자', date: '기록 연대', audience: '처음 독자', purpose: '목적',
    themes: '주요 주제', structure: '구조', narrative: '흐름', importance: '왜 중요한가', role: '역할',
    events: '주요 사건', relationships: '관계', identification: '위치', notes: '해설',
  },
  en: {
    overview: 'Overview', context: 'What came before', summary: 'What happens', background: 'Historical background',
    culture: 'Customs and culture', people_places: 'People and places', message: 'Message', significance: 'Significance',
    connections: 'Connections', setting: 'Setting', authorship: 'Authorship', date: 'Date', audience: 'Audience',
    purpose: 'Purpose', themes: 'Themes', structure: 'Structure', narrative: 'Narrative', importance: 'Why it matters',
    role: 'Role', events: 'Key events', relationships: 'Relationships', identification: 'Location', notes: 'Commentary',
  },
};

export function DetailStack() {
  const { detail } = useApp();
  if (!detail.length) return null;
  const top = detail[detail.length - 1];
  return <DetailSheet key={`${detail.length}:${top}`} target={top} depth={detail.length} />;
}

function DetailSheet({ target, depth }: { target: string; depth: number }) {
  const [id, anchor] = target.split('#');
  const app = useApp();
  const { t, lang, settings, available, indexById, canonById, closeDetail, openDetail, bookmarks, progress, toggleBookmark, toggleLearned, markSeen } = app;
  const [entry, setEntry] = useState<ContentEntry | null>(null);
  const [failed, setFailed] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const relatedRef = useRef<HTMLElement>(null);
  const item = indexById.get(id);

  useEffect(() => {
    loadEntry(id).then(setEntry, () => setFailed(true));
    markSeen(id);
  }, [id, markSeen]);

  useEffect(() => {
    if (entry && anchor === 'related') relatedRef.current?.scrollIntoView({ block: 'start' });
  }, [entry, anchor]);

  // Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDetail();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [closeDetail]);

  const { value: text, lang: shown } = pickLang(entry?.text, lang);
  const other = entry && shown ? (Object.keys(entry.text) as Lang[]).find((l) => l !== shown && entry.text[l]) : undefined;
  const otherText = other ? entry?.text[other] : undefined;
  const sLang = shown ?? lang;

  const showSource = settings.includeOtherLang;
  const chapterId = (ref: string) => {
    const p = parseRef(ref);
    const cid = p && `chapter:${p.book}.${p.chapter}`;
    return cid && available(cid) ? cid : undefined;
  };
  const canOpen = (ref: string) => !!chapterId(ref);
  const onRef = (ref: string) => {
    const cid = chapterId(ref);
    if (cid) openDetail(cid);
  };
  // verse references are language-neutral, but notes on them are not
  const keyVerses = text?.keyVerses?.length ? text.keyVerses : otherText?.keyVerses?.map((k) => ({ ref: k.ref }));

  const saved = bookmarks.has(id);
  const learned = !!progress.get(id)?.learnedAt;
  const place = item ? placeLabel(item, sLang, canonById) : undefined;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper sheet-in" role="dialog" aria-modal="true" aria-label={text?.title}>
      <div className="safe-top border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-1 px-2 pb-2">
          <button type="button" onClick={closeDetail} className="flex h-11 w-11 items-center justify-center rounded-full active:bg-paper-2" aria-label={depth > 1 ? t('action.back') : t('action.close')}>
            {depth > 1 ? <IconBack /> : <IconClose />}
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-xs uppercase tracking-[0.12em] text-muted">
            {item && t(`type.${item.type}` as StringKey)}
            {place && item?.type !== 'book_overview' ? ` · ${place}` : ''}
          </span>
          <button
            type="button"
            aria-pressed={saved}
            aria-label={t('action.save')}
            onClick={() => text && item && toggleBookmark({ id, title: text.title, summary: text.summary, type: item.type, book: item.book, chapter: item.chapter, lang: sLang })}
            className={`flex h-11 w-11 items-center justify-center rounded-full active:bg-paper-2 ${saved ? 'text-accent' : 'text-muted'}`}
          >
            <IconBookmark filled={saved} />
          </button>
          <button type="button" aria-pressed={learned} aria-label={t('action.markLearned')} onClick={() => toggleLearned(id)} className={`flex h-11 w-11 items-center justify-center rounded-full active:bg-paper-2 ${learned ? 'text-accent' : 'text-muted'}`}>
            <IconCheck filled={learned} />
          </button>
        </div>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-2xl px-6 pt-8 pb-[calc(env(safe-area-inset-bottom)+4rem)]">
          {failed && <p className="text-muted">{t('common.offline')}</p>}
          {!entry && !failed && <p className="text-muted">{t('feed.loading')}</p>}
          {entry && text && (
            <div lang={shown} className="fade-in">
              <h1 className="serif text-balance text-[2rem] leading-[1.2] font-semibold tracking-[-0.01em]">{text.title}</h1>
              <p className="mt-5 text-[1.08rem] leading-[1.85] text-ink-2">{text.summary}</p>
              <div className="mt-4">{item && <StatusBadge item={item} shownLang={shown} />}</div>

              {entry.type === 'chapter_overview' && entry.book && entry.chapter && <ChapterNav book={entry.book} chapter={entry.chapter} />}
              {entry.type === 'book_overview' && entry.book && (
                <button type="button" onClick={() => app.navigate(`#/journey/${entry.book}`)} className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper active:opacity-80">
                  <IconRoute className="h-4 w-4" /> {t('action.startJourney')}
                </button>
              )}

              <Facts text={text} t={t} />
              <Sections sections={text.sections} lang={sLang} onRef={onRef} canOpen={canOpen} />
              {showSource && !text.sections.length && otherText && otherText.sections.length > 0 && (
                <details className="mt-10 rounded-2xl border border-line px-5 py-4" open={!text.facts?.length}>
                  <summary className="cursor-pointer text-sm font-medium text-ink-2">
                    {t('detail.sourceLang')} · {otherText.title}
                  </summary>
                  <div lang={other}>
                    <Facts text={otherText} t={t} />
                    <Sections sections={otherText.sections} lang={other!} onRef={onRef} canOpen={canOpen} />
                  </div>
                </details>
              )}
              <KeyVerses verses={keyVerses} t={t} />
              {/* the study notes exist only in English */}
              {(sLang === 'en' || showSource) && entry.type === 'chapter_overview' && entry.book && entry.chapter && <StudyNotes book={entry.book} chapter={entry.chapter} onRef={onRef} canOpen={canOpen} />}
              <section ref={relatedRef} className="scroll-mt-4">
                <Related entry={entry} />
              </section>
              <Sources entry={entry} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-12 mb-4 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{children}</h2>;
}

function BasisChip({ basis }: { basis?: Section['basis'] }) {
  const { t } = useApp();
  if (!basis) return null;
  const color = { scripture: 'text-ink-2', historical: 'text-sky', tradition: 'text-plum', scholarly: 'text-sky', interpretation: 'text-accent' }[basis];
  return <span className={`ml-2 rounded-full border border-current/30 px-2 py-px text-[0.65rem] font-medium tracking-normal normal-case ${color}`}>{t(`basis.${basis}` as StringKey)}</span>;
}

function Facts({ text, t }: { text: LocalizedText; t: (k: StringKey) => string }) {
  if (!text.facts?.length) return null;
  return (
    <>
      <SectionTitle>{t('detail.facts')}</SectionTitle>
      <dl className="grid gap-x-6 gap-y-4 rounded-2xl bg-paper-2 p-5 sm:grid-cols-2">
        {text.facts.map((f, i) => (
          <div key={i}>
            <dt className="text-xs text-muted">
              {f.label ?? f.key}
              {f.disputed && <span className="ml-1.5 text-accent">· {t('badge.disputed')}</span>}
              {f.basis === 'tradition' && <span className="ml-1.5 text-plum">· {t('basis.tradition')}</span>}
            </dt>
            <dd className="mt-0.5 text-[0.95rem] leading-6 text-ink">{f.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Sections({ sections, lang, onRef, canOpen }: { sections: Section[]; lang: Lang; onRef: (r: string) => void; canOpen: (r: string) => boolean }) {
  return (
    <>
      {sections.map((s, i) => (
        <section key={i}>
          <h2 className="mt-10 mb-3 flex flex-wrap items-center text-[1.15rem] font-semibold text-ink">
            {s.heading ?? KIND_LABEL[lang][s.kind] ?? s.kind}
            <BasisChip basis={s.basis} />
          </h2>
          <Markup text={s.body} onRef={onRef} canOpen={canOpen} className="text-[1.02rem] leading-[1.85] text-ink-2" />
        </section>
      ))}
    </>
  );
}

function KeyVerses({ verses, t }: { verses?: { ref: string; note?: string }[]; t: (k: StringKey) => string }) {
  if (!verses?.length) return null;
  return (
    <>
      <SectionTitle>{t('detail.keyVerses')}</SectionTitle>
      <div className="space-y-7">
        {verses.slice(0, 8).map((k) => (
          <div key={k.ref}>
            <VerseQuote refStr={k.ref} max={4} />
            {k.note && <p className="mt-2 pl-4 text-sm leading-6 text-muted">{k.note}</p>}
          </div>
        ))}
      </div>
    </>
  );
}

function ChapterNav({ book, chapter }: { book: string; chapter: number }) {
  const { t, canonById, openDetail, available, translation: tr } = useApp();
  const b = canonById.get(book);
  const [open, setOpen] = useState(false);
  const bible = useBible(tr?.id ?? '', open && tr ? book : undefined);
  if (!b) return null;
  const prev = chapter > 1 ? `chapter:${book}.${chapter - 1}` : null;
  const next = chapter < b.chapters ? `chapter:${book}.${chapter + 1}` : null;
  const btn = 'rounded-full border border-line px-3.5 py-1.5 text-sm text-ink-2 active:bg-paper-2 disabled:opacity-40';
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2">
        {tr && (
          <button type="button" className={btn} onClick={() => setOpen((o) => !o)}>
            {open ? t('detail.hideChapter') : t('detail.readChapter')}
          </button>
        )}
        {available(`book:${book}`) && (
          <button type="button" className={btn} onClick={() => openDetail(`book:${book}`)}>
            {t('detail.bookOverview')}
          </button>
        )}
        <button type="button" className={btn} disabled={!prev || !available(prev)} onClick={() => prev && openDetail(prev)}>
          ← {t('detail.prevChapter')}
        </button>
        <button type="button" className={btn} disabled={!next || !available(next)} onClick={() => next && openDetail(next)}>
          {t('detail.nextChapter')} →
        </button>
      </div>
      {open && tr && (
        <div className="mt-6 rounded-2xl bg-paper-2 p-5" lang={tr.lang}>
          <p className="mb-3 text-xs text-muted">
            {formatRef(`${book}.${chapter}`, tr.lang, b)} · {tr.name}
          </p>
          <div className="serif text-[1.02rem] leading-8 text-ink-2">
            {bible?.chapters[chapter - 1]?.verses.map((v) => (
              <span key={v.label}>
                <sup className="mr-0.5 font-sans text-[0.65em] text-muted">{v.label}</sup>
                {v.t}{' '}
              </span>
            )) ?? '…'}
          </div>
        </div>
      )}
    </div>
  );
}

function StudyNotes({ book, chapter, onRef, canOpen }: { book: string; chapter: number; onRef: (r: string) => void; canOpen: (r: string) => boolean }) {
  const { t, canonById } = useApp();
  const [notes, setNotes] = useState<{ ref: string; text: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open && !notes) loadNotes(book, chapter).then((n) => setNotes(n ?? []), () => setNotes([]));
  }, [open, notes, book, chapter]);
  const b = canonById.get(book);
  return (
    <section className="mt-12 rounded-2xl border border-line">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
        <span>
          <span className="block font-semibold text-ink">{t('detail.studyNotes')}</span>
          <span className="block text-xs text-muted">{t('detail.studyNotesHint')}</span>
        </span>
        <IconChevron className={`h-4 w-4 text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-line px-5 pb-5" lang="en">
          {!notes && <p className="py-4 text-sm text-muted">…</p>}
          {notes?.map((n, i) => (
            <div key={i} className="border-b border-line py-4 last:border-b-0">
              <p className="mb-1.5 text-xs font-semibold text-accent">{b ? formatRef(n.ref, 'en', b, true) : n.ref}</p>
              <Markup text={n.text} onRef={onRef} canOpen={canOpen} className="text-[0.95rem] leading-7 text-ink-2" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Related({ entry }: { entry: ContentEntry }) {
  const { t, indexById, available, openDetail } = useApp();
  const ids = useMemo(() => {
    const out: string[] = [];
    const add = (id: string) => available(id) && id !== entry.id && !out.includes(id) && out.push(id);
    if (entry.type === 'chapter_overview' && entry.book) add(`book:${entry.book}`);
    for (const r of entry.relations) if (r.type !== 'part_of') add(r.target);
    for (const r of indexById.get(entry.id)?.related ?? []) add(r);
    return out.slice(0, 14);
  }, [entry, indexById, available]);
  const items = ids.map((id) => indexById.get(id));
  const cards = useCardTexts(items);
  const notes = new Map(entry.relations.map((r) => [r.target, r.note]));
  const { lang } = useApp();
  if (!ids.length) return null;
  return (
    <>
      <SectionTitle>{t('detail.related')}</SectionTitle>
      <div>
        {items.map(
          (it) =>
            it && (
              <div key={it.id}>
                <ListItem item={it} card={cards.get(it.id)} onClick={() => openDetail(it.id)} />
                {notes.get(it.id)?.[lang] && <p className="-mt-2 mb-3 pl-5 text-sm leading-6 text-muted">{notes.get(it.id)?.[lang]}</p>}
              </div>
            ),
        )}
      </div>
    </>
  );
}

function Sources({ entry }: { entry: ContentEntry }) {
  const { t, lang } = useApp();
  const [defs, setDefs] = useState<SourceDef[]>([]);
  useEffect(() => {
    loadSources().then(setDefs, () => setDefs([]));
  }, []);
  const byId = new Map(defs.map((d) => [d.id, d]));
  return (
    <>
      <SectionTitle>{t('detail.sources')}</SectionTitle>
      <div className="space-y-4 text-sm leading-6 text-ink-2">
        <p className="rounded-xl bg-paper-2 px-4 py-3">{t(`detail.status.${entry.review.status}` as StringKey)}</p>
        <ul className="space-y-2">
          {entry.sources.map((s, i) => {
            const d = byId.get(s.source);
            return (
              <li key={i}>
                <span className="font-medium text-ink">{d?.title ?? s.source}</span>
                {s.locator && <span className="text-muted"> — {s.locator}</span>}
                {/* citation annotations are written in English */}
                {lang === 'en' && s.supports && <span className="block text-xs text-muted">{s.supports}</span>}
                {d?.license && <span className="block text-xs text-muted">{d.license}</span>}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted">
          {t('detail.version')} {entry.version} · {t('detail.updated')} {entry.updated}
          {entry.review.reviewedBy ? ` · ${entry.review.reviewedBy}` : ''}
        </p>
        <p className="text-xs text-muted">{t('detail.commentaryNote')}</p>
      </div>
    </>
  );
}
