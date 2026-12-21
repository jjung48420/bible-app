import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, exportBackup, getAllBookmarks, getAllProgress, importBackup, kvGet, kvSet, putBookmark, putProgress, resetDbConnection } from '../src/storage/db';

beforeEach(async () => {
  await resetDbConnection();
  await new Promise((r) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = () => r(null);
  });
});

describe('backup', () => {
  it('round-trips progress, bookmarks and settings', async () => {
    await putProgress({ id: 'chapter:RUT.1', seenCount: 2, firstSeen: 1, lastSeen: 5, learnedAt: 5, reviewCount: 0 });
    await putBookmark({ id: 'book:JON', createdAt: 3, title: '요나', type: 'book_overview', book: 'JON', lang: 'ko' });
    await kvSet('settings', { contentLang: 'ko' });
    const data = JSON.parse(JSON.stringify(await exportBackup()));

    await resetDbConnection();
    await new Promise((r) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => r(null);
    });
    expect(await getAllProgress()).toEqual([]);

    const r = await importBackup(data);
    expect(r).toEqual({ progress: 1, bookmarks: 1 });
    expect((await getAllProgress())[0].learnedAt).toBe(5);
    expect((await getAllBookmarks())[0].title).toBe('요나');
    expect(await kvGet('settings')).toEqual({ contentLang: 'ko' });
  });

  it('merges instead of overwriting newer local progress', async () => {
    await putProgress({ id: 'chapter:RUT.1', seenCount: 9, firstSeen: 1, lastSeen: 100, learnedAt: 50, reviewCount: 2 });
    await importBackup({ app: 'bible-scroll', version: 1, exportedAt: '', progress: [{ id: 'chapter:RUT.1', seenCount: 1, firstSeen: 0, lastSeen: 10, reviewCount: 0 }], bookmarks: [], kv: {} });
    const [p] = await getAllProgress();
    expect(p).toMatchObject({ seenCount: 9, firstSeen: 0, lastSeen: 100, learnedAt: 50, reviewCount: 2 });
  });

  it('rejects foreign files', async () => {
    await expect(importBackup({ hello: 1 })).rejects.toThrow();
  });
});
