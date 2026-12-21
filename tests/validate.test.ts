import { describe, expect, it } from 'vitest';
import { validateEntries } from '../pipeline/lib/validate';
import { entryPath, type CanonEntry } from '../pipeline/lib/entries';
import type { ContentEntry, SourceDef } from '../src/schema/content';

const canon: CanonEntry[] = [
  { id: 'RUT', num: 8, testament: 'OT', chapters: 4, name: { ko: '룻기', en: 'Ruth' }, abbr: { ko: '룻', en: 'Ruth' }, division: 'history', verses: [22, 23, 18, 22] },
];
const sources: SourceDef[] = [{ id: 'tyndale-osn', title: 'T', license: 'CC BY-SA 4.0' }];
const base = (): ContentEntry => ({
  schema: 1,
  id: 'chapter:RUT.1',
  type: 'chapter_overview',
  version: 1,
  updated: '2026-12-21',
  book: 'RUT',
  chapter: 1,
  refs: ['RUT.1'],
  tags: ['loyalty'],
  relations: [],
  sources: [{ source: 'tyndale-osn' }],
  review: { status: 'needs_review', flags: ['ai_generated'] },
  text: { ko: { origin: 'authored', title: '제목', summary: '요약', sections: [{ kind: 'summary', body: '본문', basis: 'scripture' }], keyVerses: [{ ref: 'RUT.1.16' }] } },
});
const run = (e: unknown) => validateEntries([{ file: entryPath((e as ContentEntry).id), data: e }], canon, sources).issues;

describe('validateEntries', () => {
  it('accepts a good entry', () => {
    expect(run(base()).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('rejects verses that do not exist', () => {
    const e = base();
    e.text.ko!.keyVerses = [{ ref: 'RUT.1.40' }];
    expect(run(e).some((i) => i.msg.includes('verse out of range'))).toBe(true);
  });
  it('refuses "verified" without a reviewer', () => {
    const e = base();
    e.review = { status: 'verified', flags: [] };
    expect(run(e).some((i) => i.level === 'error')).toBe(true);
  });
  it('rejects unknown sources and dangling chapter relations', () => {
    const e = base();
    e.sources = [{ source: 'made-up-book' }];
    e.relations = [{ type: 'related', target: 'chapter:RUT.9' }];
    const msgs = run(e).map((i) => i.msg).join('\n');
    expect(msgs).toContain('unknown source');
    expect(msgs).toContain('relation target does not exist');
  });
  it('warns about over-long authored summaries', () => {
    const e = base();
    e.text.ko!.summary = '가'.repeat(400);
    expect(run(e).some((i) => i.level === 'warning' && i.msg.includes('summary'))).toBe(true);
  });
});
