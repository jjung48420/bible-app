/**
 * Parse reference sources into the pipeline cache (pipeline/.cache, git-ignored).
 *
 *   Tyndale Open Study Notes (CC BY-SA 4.0)   $BIBLE_DATA_DIR/raw/tyndale/tyndale_open-studynotes.zip
 *     StudyNotes.xml          → .cache/tyndale/notes/<BOOK>.json
 *     BookIntroSummaries.xml  → .cache/tyndale/intros.json (purpose/author/date/setting)
 *     BookIntros.xml          → .cache/tyndale/intros.json (overview + sections)
 *     Profiles.xml            → .cache/tyndale/profiles.json
 *     ThemeNotes.xml          → .cache/tyndale/themes.json
 *   Korean translation of the 66 intro summaries, from the dataset project
 *     ../src/intros-ko.js     → .cache/intros-ko.json
 *
 * Nothing in the dataset folder is modified; the zip is read with `unzip -p`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CANON } from '../../src/lib/canon';
import { parseRef } from '../../src/lib/refs';
import { CACHE_DIR, DATA_PROJECT_DIR, TYNDALE_ZIP, requireDataset } from '../lib/paths';
import { writeJson } from '../lib/io';
import { decodeEntities, normalizeRef, paragraphs, parseItems } from '../lib/tyndale';

requireDataset();
if (!existsSync(TYNDALE_ZIP)) {
  console.error(`Tyndale zip not found: ${TYNDALE_ZIP}`);
  process.exit(1);
}
const read = (name: string) =>
  execFileSync('unzip', ['-p', TYNDALE_ZIP, `Tyndale Open Study Notes/${name}`], { encoding: 'utf8', maxBuffer: 64 << 20 });

const T = path.join(CACHE_DIR, 'tyndale');
const warnings: string[] = [];

/* ---------- study notes ---------- */
export interface CachedNote { ref: string; c: number; v: number; ec: number; ev?: number; text: string }
{
  const items = parseItems(read('StudyNotes.xml'));
  const byBook = new Map<string, CachedNote[]>();
  for (const it of items) {
    const ref = normalizeRef(it.refs || it.name);
    if (!ref) {
      warnings.push(`note ref unparsed: ${it.name}`);
      continue;
    }
    const p = parseRef(ref)!;
    const text = paragraphs(it.body).map((x) => (x.cls.startsWith('sn-list') ? `– ${x.text}` : x.text)).join('\n\n');
    if (!text) continue;
    const arr = byBook.get(p.book) ?? [];
    arr.push({ ref, c: p.chapter, v: p.verse ?? 1, ec: p.endChapter ?? p.chapter, ev: p.endVerse, text });
    byBook.set(p.book, arr);
  }
  let n = 0;
  for (const [book, notes] of byBook) {
    writeJson(path.join(T, 'notes', `${book}.json`), notes, false);
    n += notes.length;
  }
  console.log(`study notes: ${n} across ${byBook.size} books`);
}

/* ---------- book intros ---------- */
/** Known typos in the source, fixed here so every change is auditable (CC BY-SA requires noting changes). */
const TYNDALE_FIXES: [string, string][] = [['the Festivalfeast of Purim', 'the Festival of Purim']];
const applyFixes = (t: string) => TYNDALE_FIXES.reduce((s, [a, b]) => s.split(a).join(b), t);

{
  const sums = parseItems(read('BookIntroSummaries.xml'));
  const intros = parseItems(read('BookIntros.xml'));
  if (sums.length !== 66 || intros.length !== 66) throw new Error('expected 66 intro items');
  const out = CANON.map((b, i) => {
    const sRef = normalizeRef(sums[i].refs);
    const iRef = normalizeRef(intros[i].refs);
    if (!sRef?.startsWith(b.id + '.') || !iRef?.startsWith(b.id + '.')) warnings.push(`intro order check failed for ${b.id}: ${sums[i].refs} / ${intros[i].refs}`);
    const summary: Record<string, string> = {};
    let key = '';
    for (const p of paragraphs(sums[i].body)) {
      if (p.cls === 'intro-sidebar-h1') key = p.text;
      else if (key && p.cls.startsWith('intro-sidebar-body')) summary[key] = applyFixes(summary[key] ? `${summary[key]} ${p.text}` : p.text);
    }
    const paras = paragraphs(intros[i].body);
    const overview = paras.filter((p) => p.cls === 'intro-overview').map((p) => p.text).join('\n\n');
    const sections: { heading: string; sidebar?: boolean; text: string }[] = [];
    let cur: (typeof sections)[number] | null = null;
    for (const p of paras) {
      if (p.cls === 'intro-h1' || p.cls === 'intro-sidebar-h1') {
        cur = { heading: p.text, sidebar: p.cls === 'intro-sidebar-h1' || undefined, text: '' };
        sections.push(cur);
      } else if (cur && p.cls !== 'intro-title' && p.cls !== 'intro-overview') {
        const t = p.cls.includes('list') ? `– ${p.text}` : p.text;
        cur.text += (cur.text ? '\n\n' : '') + t;
      }
    }
    return { book: b.id, summary, overview, sections: sections.filter((s) => s.text) };
  });
  const missing = out.filter((o) => Object.keys(o.summary).length < 4).map((o) => o.book);
  if (missing.length) warnings.push(`intro summaries with <4 fields: ${missing.join(' ')}`);
  writeJson(path.join(T, 'intros.json'), out);
  console.log(`book intros: ${out.length}`);
}

/* ---------- profiles & themes ---------- */
function articles(file: string, refsTitleCls: string, refsCls: string) {
  return parseItems(read(file)).map((it) => {
    const paras = paragraphs(it.body);
    const body = paras.filter((p) => !p.cls.endsWith('-title') && p.cls !== refsTitleCls && p.cls !== refsCls);
    const further = paras.filter((p) => p.cls === refsCls).map((p) => p.text).join(' ');
    return {
      key: it.name,
      title: decodeEntities(it.title ?? it.name).replace(/\u00a0/g, ' '),
      ref: normalizeRef(it.refs),
      paras: body.map((p) => (p.cls.includes('list') ? `– ${p.text}` : p.cls.includes('h2') ? `## ${p.text}` : p.text)),
      further,
    };
  });
}
{
  const profiles = articles('Profiles.xml', 'profile-refs-title', 'profile-refs');
  const themes = articles('ThemeNotes.xml', 'theme-refs-title', 'theme-refs');
  writeJson(path.join(T, 'profiles.json'), profiles);
  writeJson(path.join(T, 'themes.json'), themes);
  console.log(`profiles: ${profiles.length} · themes: ${themes.length}`);
}

/* ---------- Korean intro translation (from the dataset project) ---------- */
{
  const f = path.join(DATA_PROJECT_DIR, 'src/intros-ko.js');
  if (existsSync(f)) {
    const mod = (await import(pathToFileURL(f).href)) as { INTROS_KO: Record<string, Record<string, string>> };
    writeJson(path.join(CACHE_DIR, 'intros-ko.json'), mod.INTROS_KO);
    console.log(`Korean intro translations: ${Object.keys(mod.INTROS_KO).length}`);
  } else warnings.push(`Korean intro translation not found at ${f}`);
}

if (warnings.length) {
  console.warn(`\n${warnings.length} warning(s):`);
  for (const w of warnings.slice(0, 30)) console.warn('  ' + w);
}
