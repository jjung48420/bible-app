/**
 * Parser for Tyndale Open Study Notes (CC BY-SA 4.0, © 2022 Tyndale House Publishers).
 *
 * Converts the XML/HTML bodies into a small markup the app renders:
 *   [label](ref:GEN.1.22-25)   scripture link
 *   *text*                     excerpt / foreign word (italic)
 *   paragraphs separated by a blank line
 */
import { bookFromAlias } from '../../src/lib/canon';
import { parseRef } from '../../src/lib/refs';

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
};
export const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

/** "Gen.1.22-25" → "GEN.1.22-25"; returns null when unparseable. */
export function normalizeRef(raw: string): string | null {
  const first = raw.split(/[,;]/)[0].trim();
  const m = /^([1-3I]*[A-Za-z]+)\.(\d+)(?:\.(\d+))?(?:-(\d+)(?:\.(\d+))?)?$/.exec(first);
  if (!m) return null;
  const book = bookFromAlias(m[1]);
  if (!book) return null;
  const [, , c, v, e1, e2] = m;
  let ref = `${book}.${c}`;
  if (v) ref += `.${v}`;
  if (e1) {
    if (e2) ref += `-${e1}.${e2}`;
    else if (v && Number(e1) > Number(v)) ref += `-${e1}`;
    else if (!v && Number(e1) > Number(c)) ref += `-${e1}`;
    // else: malformed range (e.g. "Gen.1.3-2"); keep the start only
  }
  return parseRef(ref) ? ref : null;
}

const ITALIC = new Set(['sn-excerpt', 'hebrew', 'greek', 'sn-hebrew-chars', 'aramaic']);
const SUPPRESS = new Set(['sn-ref']);

/** Convert one HTML fragment to app markup. */
export function htmlToMarkup(html: string): string {
  const out: string[] = [];
  const stack: string[] = [];
  let suppress = 0;
  let linkRef: string | null = null;
  let linkText = '';
  const tagRe = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  const emit = (s: string) => {
    if (suppress) return;
    if (linkRef !== null) linkText += s;
    else out.push(s);
  };
  while ((m = tagRe.exec(html))) {
    const [, close, tagRaw, attrs, text] = m;
    if (text !== undefined) {
      emit(decodeEntities(text));
      continue;
    }
    const tag = tagRaw.toLowerCase();
    if (tag === 'span') {
      if (!close) {
        const cls = /class="([^"]+)"/.exec(attrs)?.[1] ?? '';
        stack.push(cls);
        if (SUPPRESS.has(cls)) suppress++;
        else if (ITALIC.has(cls)) emit('*');
      } else {
        const cls = stack.pop() ?? '';
        if (SUPPRESS.has(cls)) suppress--;
        else if (ITALIC.has(cls)) emit('*');
      }
    } else if (tag === 'a') {
      if (!close) {
        const href = /href="\?bref=([^"]+)"/.exec(attrs)?.[1];
        linkRef = href ? (normalizeRef(decodeEntities(href)) ?? '') : '';
        linkText = '';
      } else if (linkRef !== null) {
        const label = linkText;
        const ref = linkRef;
        linkRef = null;
        if (!suppress) out.push(ref ? `[${label}](ref:${ref})` : label);
      }
    } else if (tag === 'br') emit('\n');
  }
  return out
    .join('')
    .replace(/\*\s*\*/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ([,.;:!?)])/g, '$1')
    .replace(/\s*•\s*/g, '\n')
    .trim();
}

export interface Para { cls: string; text: string }
export function paragraphs(body: string): Para[] {
  return [...body.matchAll(/<p class="([^"]+)"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ cls: m[1], text: htmlToMarkup(m[2]) }));
}

export interface XmlItem { name: string; title?: string; refs: string; body: string }
export function parseItems(xml: string): XmlItem[] {
  return [...xml.matchAll(/<item name="([^"]+)"[^>]*>([\s\S]*?)<\/item>/g)].map((m) => ({
    name: m[1],
    title: m[2].match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim(),
    refs: m[2].match(/<refs>([^<]*)<\/refs>/)?.[1]?.trim() ?? '',
    body: m[2].match(/<body>([\s\S]*?)<\/body>/)?.[1] ?? '',
  }));
}

/** Strip markup to plain text (for summaries / search). */
export const plain = (markup: string) => markup.replace(/\[([^\]]*)\]\(ref:[^)]*\)/g, '$1').replace(/\*/g, '');
