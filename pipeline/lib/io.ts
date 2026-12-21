import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const readJson = <T = unknown>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;

/** Write JSON only when content changed (keeps mtimes/diffs stable → idempotent). */
export function writeJson(f: string, data: unknown, pretty = true): boolean {
  mkdirSync(path.dirname(f), { recursive: true });
  const s = pretty ? JSON.stringify(data, null, 2) + '\n' : JSON.stringify(data);
  if (existsSync(f) && readFileSync(f, 'utf8') === s) return false;
  writeFileSync(f, s);
  return true;
}

export function listJson(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJson(p));
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out.sort();
}

export const today = () => new Date().toISOString().slice(0, 10);
