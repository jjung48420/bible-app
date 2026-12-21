/**
 * Content workflow CLI.   npm run content -- <command> [targets] [flags]
 *
 *   status   [targets]                 coverage by type / status / language / origin
 *   extract  [targets|--all] [--force]  create source-extract drafts (never touches authored text)
 *   brief    <targets> [--missing] [--force]
 *                                      write generation briefs → pipeline/briefs/
 *   pending                            briefs without an authored entry yet (resume list)
 *   ingest   [file…]                   validate pipeline/inbox/*.json and store as needs_review
 *   validate                           schema + integrity + editorial checks (exit 1 on errors)
 *   review   <id> --status <s> --by <name> [--note text]
 *                                      record a human review decision
 *   export   [--statuses draft,needs_review,verified,published]
 *                                      write static data for the app → public/data/
 *
 * Targets: GEN | GEN.3 | GEN.1-11 | book:GEN | chapter:GEN.3 | person:david …
 */
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ContentEntry, REVIEW_STATUSES } from '../../src/schema/content';
import type { ContentEntry as Entry, ReviewStatus } from '../../src/schema/content';
import { expandTargets, loadAllEntries, loadCanon, loadEntry, loadSources, saveEntry } from '../lib/entries';
import { clampRefs, extractArticles, extractBook, extractChapter } from '../lib/extract';
import { briefPath, buildBrief } from '../lib/brief';
import { validateEntries } from '../lib/validate';
import { exportContent } from '../lib/export';
import { BRIEFS_DIR, INBOX_DIR, ROOT } from '../lib/paths';
import { listJson, readJson, today } from '../lib/io';

const [cmd = 'help', ...rest] = process.argv.slice(2);
const flags = new Map<string, string | true>();
const args: string[] = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a.startsWith('--')) {
    const next = rest[i + 1];
    if (next && !next.startsWith('--') && ['--status', '--by', '--note', '--statuses'].includes(a)) {
      flags.set(a, next);
      i++;
    } else flags.set(a, true);
  } else args.push(a);
}

const rel = (p: string) => path.relative(ROOT, p);
const isAuthored = (e: Entry | null) => !!e && Object.values(e.text).some((t) => t?.origin === 'authored' || t?.origin === 'translated');

function validated() {
  const canon = loadCanon();
  const { entries, issues } = validateEntries(loadAllEntries(), canon, loadSources());
  return { canon, entries, issues };
}

function printIssues(issues: ReturnType<typeof validated>['issues'], max = 60) {
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  for (const i of [...errors, ...warnings].slice(0, max)) console.log(`  ${i.level === 'error' ? '✖' : '⚠'} ${i.id}: ${i.msg}`);
  if (issues.length > max) console.log(`  … ${issues.length - max} more`);
  console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
  return errors.length;
}

switch (cmd) {
  case 'extract': {
    const canon = loadCanon();
    const force = flags.has('--force');
    const all = flags.has('--all') || !args.length;
    const targets = all ? expandTargets(canon.map((b) => b.id), canon) : expandTargets(args, canon);
    let created = 0, updated = 0, skipped = 0;
    const canonMap = new Map(canon.map((b) => [b.id, b]));
    const put = (e: Entry) => {
      clampRefs(e, canonMap);
      const prev = loadEntry(e.id);
      if (prev && (isAuthored(prev) || !force)) {
        skipped++;
        return;
      }
      if (prev) {
        e.version = prev.version + (JSON.stringify(prev.text) !== JSON.stringify(e.text) ? 1 : 0);
        if (JSON.stringify({ ...prev, updated: '' }) === JSON.stringify({ ...e, updated: '', version: prev.version })) {
          skipped++;
          return;
        }
        e.review = prev.review.status === 'draft' ? e.review : prev.review;
        updated++;
      } else created++;
      saveEntry(e);
    };
    for (const id of targets) {
      const [prefix, key] = id.split(':');
      if (prefix === 'book') put(extractBook(canon.find((b) => b.id === key)!));
      else if (prefix === 'chapter') {
        const [book, c] = key.split('.');
        put(extractChapter(canon.find((b) => b.id === book)!, Number(c)));
      }
    }
    if (all || flags.has('--articles')) for (const e of extractArticles()) put(e);
    console.log(`extract: ${created} created, ${updated} updated, ${skipped} skipped (existing${force ? ' authored' : ''})`);
    break;
  }

  case 'brief': {
    const canon = loadCanon();
    if (!args.length) throw new Error('usage: brief <targets> [--missing] [--force]');
    const all = loadAllEntries().map((x) => x.data as Entry);
    const tags = [...new Set(all.flatMap((e) => e.tags ?? []))].sort();
    let n = 0;
    for (const id of expandTargets(args, canon)) {
      const existing = loadEntry(id);
      if (flags.has('--missing') && isAuthored(existing)) continue;
      const out = briefPath(id);
      if (existsSync(out) && !flags.has('--force')) continue;
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, buildBrief(id, canon, existing, tags));
      n++;
    }
    console.log(`brief: wrote ${n} brief(s) → ${rel(BRIEFS_DIR)}/`);
    console.log(`Next: have a writer produce each JSON at the inbox path named in the brief, then run \`npm run content -- ingest\`.`);
    break;
  }

  case 'pending': {
    const briefs = listJson(BRIEFS_DIR).length ? [] : [];
    void briefs;
    const { readdirSync } = await import('node:fs');
    const files = existsSync(BRIEFS_DIR) ? readdirSync(BRIEFS_DIR).filter((f) => f.endsWith('.md')) : [];
    const pending = files.map((f) => f.replace('.md', '').replace('__', ':')).filter((id) => !isAuthored(loadEntry(id)));
    const inbox = new Set(listJson(INBOX_DIR).filter((f) => !f.includes('/done/')).map((f) => path.basename(f, '.json').replace('__', ':')));
    console.log(`${pending.length} pending of ${files.length} brief(s)`);
    for (const id of pending) console.log(`  ${id}${inbox.has(id) ? '   (in inbox — run ingest)' : ''}`);
    break;
  }

  case 'ingest': {
    const canon = loadCanon();
    const files = args.length ? args.map((a) => path.resolve(a)) : listJson(INBOX_DIR).filter((f) => !f.includes(`${path.sep}done${path.sep}`));
    const sources = loadSources();
    let ok = 0, failed = 0;
    for (const f of files) {
      const data = readJson<Record<string, unknown>>(f);
      const parsed = ContentEntry.safeParse(data);
      if (!parsed.success) {
        failed++;
        console.log(`✖ ${rel(f)}`);
        for (const i of parsed.error.issues.slice(0, 8)) console.log(`    ${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const e = parsed.data;
      // ingest never certifies content
      e.review = { status: 'needs_review', flags: [...new Set([...e.review.flags, 'ai_generated' as const])], notes: e.review.notes };
      const prev = loadEntry(e.id);
      e.version = prev ? prev.version + 1 : 1;
      e.updated = today();
      // keep the extract's source citation so provenance survives
      if (prev) for (const s of prev.sources) if (!e.sources.some((x) => x.source === s.source && x.locator === s.locator)) e.sources.push(s);
      const { issues } = validateEntries([...loadAllEntries().filter((x) => (x.data as Entry).id !== e.id), { file: path.join(ROOT, 'x'), data: e }], canon, sources);
      const mine = issues.filter((i) => i.id === e.id && !i.msg.startsWith('file should be at'));
      const errs = mine.filter((i) => i.level === 'error');
      if (errs.length) {
        failed++;
        console.log(`✖ ${rel(f)}`);
        for (const i of errs) console.log(`    ${i.msg}`);
        continue;
      }
      for (const w of mine) console.log(`  ⚠ ${e.id}: ${w.msg}`);
      saveEntry(e);
      const done = path.join(INBOX_DIR, 'done', path.basename(f));
      mkdirSync(path.dirname(done), { recursive: true });
      if (f.startsWith(INBOX_DIR)) renameSync(f, done);
      ok++;
      console.log(`✔ ${e.id} (v${e.version}, needs_review)`);
    }
    console.log(`ingest: ${ok} stored, ${failed} rejected`);
    if (failed) process.exitCode = 1;
    break;
  }

  case 'validate': {
    const { entries, issues } = validated();
    console.log(`validated ${entries.length} entries`);
    if (printIssues(issues, flags.has('--all') ? 1e9 : 60)) process.exitCode = 1;
    break;
  }

  case 'review': {
    const [id] = args;
    const status = flags.get('--status') as ReviewStatus;
    const by = flags.get('--by');
    if (!id || !REVIEW_STATUSES.includes(status)) throw new Error(`usage: review <id> --status ${REVIEW_STATUSES.join('|')} --by <name>`);
    if ((status === 'verified' || status === 'published') && typeof by !== 'string') throw new Error('--by <reviewer> is required to verify or publish');
    const e = loadEntry(id);
    if (!e) throw new Error(`no entry ${id}`);
    e.review = {
      ...e.review,
      status,
      reviewedBy: typeof by === 'string' ? by : e.review.reviewedBy,
      reviewedAt: today(),
      notes: typeof flags.get('--note') === 'string' ? (flags.get('--note') as string) : e.review.notes,
      flags: status === 'verified' || status === 'published' ? e.review.flags.filter((f) => f !== 'source_extract_unreviewed' && f !== 'needs_fact_check') : e.review.flags,
    };
    saveEntry(e);
    console.log(`${id}: ${status}${by ? ` by ${by}` : ''}`);
    break;
  }

  case 'status': {
    const { entries, canon } = validated();
    const sel = args.length ? new Set(expandTargets(args, canon)) : null;
    const list = sel ? entries.filter((e) => sel.has(e.id)) : entries;
    const table = new Map<string, Record<string, number>>();
    for (const e of list) {
      const row = table.get(e.type) ?? {};
      row.total = (row.total ?? 0) + 1;
      row[e.review.status] = (row[e.review.status] ?? 0) + 1;
      for (const [l, t] of Object.entries(e.text)) if (t) row[`${l}:${t.origin}`] = (row[`${l}:${t.origin}`] ?? 0) + 1;
      table.set(e.type, row);
    }
    for (const [type, row] of table) console.log(`${type.padEnd(20)} ${Object.entries(row).map(([k, v]) => `${k}=${v}`).join('  ')}`);
    const chapters = canon.reduce((s, b) => s + b.chapters, 0);
    const authoredCh = list.filter((e) => e.type === 'chapter_overview' && isAuthored(e)).length;
    console.log(`\nchapters authored: ${authoredCh}/${chapters} · books: ${list.filter((e) => e.type === 'book_overview').length}/66`);
    break;
  }

  case 'export': {
    const { entries, issues, canon } = validated();
    if (printIssues(issues, 20)) {
      console.error('Fix validation errors before exporting.');
      process.exit(1);
    }
    const statuses = (typeof flags.get('--statuses') === 'string' ? (flags.get('--statuses') as string).split(',') : [...REVIEW_STATUSES]) as ReviewStatus[];
    const r = exportContent(entries, canon, loadSources(), statuses);
    console.log(`export: ${r.exported} entries · ${r.notes} verse notes · ${r.changed} files changed · ${r.removed} stale removed · contentVersion ${r.manifest.contentVersion}`);
    break;
  }

  default:
    console.log(readJson<{ scripts: Record<string, string> }>(path.join(ROOT, 'package.json')) && (await import('node:fs')).readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0]);
}
