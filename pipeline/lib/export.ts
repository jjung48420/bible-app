/**
 * Export validated entries as versioned static files for the app:
 *
 *   public/data/manifest.json              versions, counts, translations
 *   public/data/canon.json                 66 books (names, chapters, verse counts)
 *   public/data/index.json                 slim index used to rank the feed
 *   public/data/cards/<shard>.json         card text (per book; per type for topics)
 *   public/data/entries/<id>.json          full entry for the detail view
 *   public/data/notes/<BOOK>/<c>.json      Tyndale verse notes per chapter
 *   public/data/sources.json               source definitions + licences
 *
 * Only changed files are rewritten; stale files are removed.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import type { CardShardItem, ContentEntry, IndexItem, Lang, Manifest, ReviewStatus, SourceDef } from '../../src/schema/content';
import { CONTENT_SCHEMA_VERSION } from '../../src/schema/content';
import { APP_NAME } from '../../src/config';
import { PUBLIC_DATA, TRANSLATIONS } from './paths';
import { writeJson } from './io';
import type { CanonEntry } from './entries';
import { notesFor } from './extract';

const SHARD_BY_TYPE: Record<string, string> = {
  historical_context: 'history',
  character: 'people',
  location: 'places',
  concept: 'concepts',
};
export const shardOf = (e: ContentEntry) =>
  e.type === 'book_overview' || e.type === 'chapter_overview' ? e.book! : SHARD_BY_TYPE[e.type];
export const entryFile = (id: string) => `entries/${id.replace(':', '__')}.json`;

export function exportContent(entries: ContentEntry[], canon: CanonEntry[], sources: SourceDef[], statuses: ReviewStatus[]) {
  const written = new Set<string>();
  let changed = 0;
  const out = (rel: string, data: unknown, pretty = false) => {
    written.add(rel);
    if (writeJson(path.join(PUBLIC_DATA, rel), data, pretty)) changed++;
  };

  const chosen = entries.filter((e) => statuses.includes(e.review.status));
  const ids = new Set(chosen.map((e) => e.id));

  // undirected relation graph
  const related = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!ids.has(a as never) || !ids.has(b as never) || a === b) return;
    (related.get(a) ?? related.set(a, new Set()).get(a)!).add(b);
  };
  for (const e of chosen)
    for (const r of e.relations) {
      if (r.type === 'part_of') continue; // implicit (chapter ↔ book) in the app
      link(e.id, r.target);
      link(r.target, e.id);
    }

  const index: IndexItem[] = [];
  const shards = new Map<string, CardShardItem[]>();
  for (const e of chosen) {
    const langs = (Object.keys(e.text) as Lang[]).filter((l) => e.text[l]);
    const shard = shardOf(e);
    index.push({
      id: e.id,
      type: e.type,
      book: e.book,
      chapter: e.chapter,
      tags: e.tags,
      langs,
      status: e.review.status,
      origins: Object.fromEntries(langs.map((l) => [l, e.text[l]!.origin])),
      related: [...(related.get(e.id) ?? [])].slice(0, 16) as IndexItem['related'],
      order: e.order,
      shard,
    });
    const card: CardShardItem = { id: e.id, refs: e.refs, text: {} };
    for (const l of langs) {
      const t = e.text[l]!;
      card.text[l] = { title: t.title, summary: t.summary, origin: t.origin, verse: t.keyVerses?.[0]?.ref };
    }
    (shards.get(shard) ?? shards.set(shard, []).get(shard)!).push(card);
    out(entryFile(e.id), e);
  }

  const shardNames = [...shards.keys()].sort();
  for (const s of shardNames) out(`cards/${s}.json`, shards.get(s));
  out('index.json', index);
  out('canon.json', canon);
  out('sources.json', sources, true);

  // per-chapter verse notes
  let notesCount = 0;
  for (const b of canon) {
    let notes: ReturnType<typeof notesFor>;
    try {
      notes = notesFor(b.id);
    } catch {
      continue; // sources not imported on this machine: keep existing files
    }
    for (let c = 1; c <= b.chapters; c++) {
      const list = notes.filter((n) => n.c === c).map((n) => ({ ref: n.ref, text: n.text }));
      if (list.length) {
        out(`notes/${b.id}/${c}.json`, list);
        notesCount += list.length;
      }
    }
  }

  const hash = createHash('sha1');
  hash.update(JSON.stringify(index));
  for (const s of shardNames) hash.update(JSON.stringify(shards.get(s)));
  const counts: Record<string, number> = {};
  for (const e of chosen) counts[e.type] = (counts[e.type] ?? 0) + 1;
  const manifest: Manifest = {
    app: APP_NAME,
    schema: CONTENT_SCHEMA_VERSION,
    contentVersion: hash.digest('hex').slice(0, 12),
    generatedAt: new Date().toISOString(),
    langs: ['ko', 'en'],
    translations: Object.values(TRANSLATIONS)
      .filter((t) => t.public)
      .map((t) => ({ id: t.id, lang: t.lang, name: t.name, license: t.license, path: `bible/${t.id}` })),
    counts,
    shards: shardNames,
    statuses,
  };
  // keep generatedAt stable when nothing else changed
  const prevFile = path.join(PUBLIC_DATA, 'manifest.json');
  if (existsSync(prevFile)) {
    try {
      const prev = JSON.parse(readFileSync(prevFile, 'utf8')) as Manifest;
      if (prev.contentVersion === manifest.contentVersion) manifest.generatedAt = prev.generatedAt;
    } catch {
      /* ignore */
    }
  }
  out('manifest.json', manifest, true);

  // remove stale generated files
  let removed = 0;
  for (const dir of ['cards', 'entries', 'notes']) {
    const walk = (rel: string) => {
      const abs = path.join(PUBLIC_DATA, rel);
      if (!existsSync(abs)) return;
      for (const f of readdirSync(abs)) {
        const r = `${rel}/${f}`;
        if (statSync(path.join(PUBLIC_DATA, r)).isDirectory()) walk(r);
        else if (!written.has(r) && !(dir === 'notes' && notesCount === 0)) {
          rmSync(path.join(PUBLIC_DATA, r));
          removed++;
        }
      }
    };
    walk(dir);
  }
  return { exported: chosen.length, changed, removed, notes: notesCount, manifest };
}
