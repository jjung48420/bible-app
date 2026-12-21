/**
 * Pipeline paths and dataset configuration.
 *
 * The original Bible dataset is read-only input. Point the importer at it with
 * BIBLE_DATA_DIR (absolute path to the folder containing books.json,
 * aligned.json and raw/). Put it in `.env.local` (git-ignored) or the shell.
 * Default: ../bible/data, i.e. the sibling KRV·NKJV project.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEnvLocal() {
  const f = path.join(ROOT, '.env.local');
  if (!existsSync(f)) return;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnvLocal();

export const DATA_DIR = path.resolve(ROOT, process.env.BIBLE_DATA_DIR ?? '../bible/data');
/** The dataset project's src/ (for its Korean intro translation module). */
export const DATA_PROJECT_DIR = path.resolve(DATA_DIR, '..');
export const TYNDALE_ZIP = path.join(DATA_DIR, 'raw/tyndale/tyndale_open-studynotes.zip');

export const CONTENT_DIR = path.join(ROOT, 'content');
export const ENTRIES_DIR = path.join(CONTENT_DIR, 'entries');
export const CANON_FILE = path.join(CONTENT_DIR, 'canon.json');
export const SOURCES_FILE = path.join(CONTENT_DIR, 'sources.json');

/** Git-ignored working cache (parsed sources). */
export const CACHE_DIR = path.join(ROOT, 'pipeline/.cache');
export const BRIEFS_DIR = path.join(ROOT, 'pipeline/briefs');
export const INBOX_DIR = path.join(ROOT, 'pipeline/inbox');

export const PUBLIC_DATA = path.join(ROOT, 'public/data');

/**
 * Translations whose text may be redistributed publicly. Anything not listed
 * here is written to a git-ignored folder and left out of CI builds.
 */
export const TRANSLATIONS = {
  krv: { id: 'krv', lang: 'ko', name: '개역한글', license: 'Public domain (copyright expired 2011)', public: true },
  nkjv: {
    id: 'nkjv',
    lang: 'en',
    name: 'New King James Version',
    license: 'NKJV® © 1982 Thomas Nelson. All rights reserved. Personal use only — not redistributed.',
    public: false,
  },
} as const;
export type TranslationId = keyof typeof TRANSLATIONS;

export function requireDataset() {
  if (!existsSync(DATA_DIR)) {
    console.error(`Bible dataset not found at ${DATA_DIR}.\nSet BIBLE_DATA_DIR in .env.local to the folder containing books.json and aligned.json.`);
    process.exit(1);
  }
}
