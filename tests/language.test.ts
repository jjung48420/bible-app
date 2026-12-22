import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inLanguage, rankFeed } from '../src/feed/recommend';
import { tagLabel } from '../src/i18n/tags';
import type { IndexItem } from '../src/schema/content';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/storage/db';

const index = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as IndexItem[];

describe('single language choice', () => {
  it('defaults to Korean without English-only content', () => {
    expect(normalizeSettings()).toMatchObject({ lang: 'ko', includeOtherLang: false });
  });

  it('upgrades old settings that mixed languages, keeping the rest', () => {
    const s = normalizeSettings({ uiLang: 'ko', contentLang: 'en', includeOtherLang: true, theme: 'dark', textScale: 1.12 });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, lang: 'en', includeOtherLang: false, theme: 'dark', textScale: 1.12 });
  });

  it('keeps an opt-in made after the upgrade', () => {
    expect(normalizeSettings({ lang: 'ko', includeOtherLang: true }).includeOtherLang).toBe(true);
  });

  it.each(['ko', 'en'] as const)('the real feed in %s only offers cards written in it', (lang) => {
    let history: string[] = [];
    for (let i = 0; i < 6; i++) {
      const picks = rankFeed(
        { items: index, progress: new Map(), history, bookmarks: new Set(), interests: [], lang, includeOtherLang: false, includeExtracts: true, now: Date.now() },
        12,
      );
      expect(picks.length).toBeGreaterThan(0);
      history = [...history, ...picks.map((p) => p.id)];
    }
    const byId = new Map(index.map((i) => [i.id as string, i]));
    expect(history.every((id) => inLanguage(byId.get(id)!, lang, false))).toBe(true);
  });

  it('every tag a Korean reader can see has a Korean label', () => {
    const counts = new Map<string, number>();
    for (const i of index) for (const t of i.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    const shown = [...counts].filter(([, n]) => n >= 2).map(([t]) => t);
    expect(shown.filter((t) => !/[가-힣]/.test(tagLabel(t, 'ko')))).toEqual([]);
  });
});
