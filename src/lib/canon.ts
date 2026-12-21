/**
 * Static canon tables shared by the pipeline and the app:
 * book ids, Korean abbreviations, browse divisions and source-name aliases.
 * Chapter/verse counts come from the imported dataset (content/canon.json).
 */
import type { BookId } from '../schema/content';

export interface CanonBook {
  id: BookId;
  koAbbr: string;
  division: DivisionId;
  /** Aliases used by external sources (lowercased, roman numerals normalized). */
  aliases: string[];
}

export type DivisionId =
  | 'law'
  | 'history'
  | 'wisdom'
  | 'major_prophets'
  | 'minor_prophets'
  | 'gospels'
  | 'acts'
  | 'pauline'
  | 'general'
  | 'apocalyptic';

export const DIVISIONS: { id: DivisionId; ko: string; en: string }[] = [
  { id: 'law', ko: '율법서', en: 'Law (Pentateuch)' },
  { id: 'history', ko: '역사서', en: 'Historical Books' },
  { id: 'wisdom', ko: '시가서', en: 'Wisdom & Poetry' },
  { id: 'major_prophets', ko: '대선지서', en: 'Major Prophets' },
  { id: 'minor_prophets', ko: '소선지서', en: 'Minor Prophets' },
  { id: 'gospels', ko: '복음서', en: 'Gospels' },
  { id: 'acts', ko: '역사서', en: 'Acts' },
  { id: 'pauline', ko: '바울 서신', en: 'Pauline Letters' },
  { id: 'general', ko: '공동 서신', en: 'General Letters' },
  { id: 'apocalyptic', ko: '예언서', en: 'Apocalyptic' },
];

const B = (id: string, koAbbr: string, division: DivisionId, ...aliases: string[]): CanonBook => ({
  id,
  koAbbr,
  division,
  aliases,
});

export const CANON: CanonBook[] = [
  B('GEN', '창', 'law', 'gen'),
  B('EXO', '출', 'law', 'exod', 'ex', 'exo'),
  B('LEV', '레', 'law', 'lev'),
  B('NUM', '민', 'law', 'num'),
  B('DEU', '신', 'law', 'deut', 'dt'),
  B('JOS', '수', 'history', 'josh'),
  B('JDG', '삿', 'history', 'judg'),
  B('RUT', '룻', 'history', 'ruth'),
  B('1SA', '삼상', 'history', '1sam'),
  B('2SA', '삼하', 'history', '2sam'),
  B('1KI', '왕상', 'history', '1kgs', '1kings'),
  B('2KI', '왕하', 'history', '2kgs', '2kings'),
  B('1CH', '대상', 'history', '1chr'),
  B('2CH', '대하', 'history', '2chr'),
  B('EZR', '스', 'history', 'ezra'),
  B('NEH', '느', 'history', 'neh'),
  B('EST', '에', 'history', 'esth'),
  B('JOB', '욥', 'wisdom', 'job'),
  B('PSA', '시', 'wisdom', 'ps', 'pss', 'psa'),
  B('PRO', '잠', 'wisdom', 'pr', 'prov'),
  B('ECC', '전', 'wisdom', 'eccl', 'eccles'),
  B('SNG', '아', 'wisdom', 'song'),
  B('ISA', '사', 'major_prophets', 'isa'),
  B('JER', '렘', 'major_prophets', 'jer'),
  B('LAM', '애', 'major_prophets', 'lam'),
  B('EZK', '겔', 'major_prophets', 'ezek'),
  B('DAN', '단', 'major_prophets', 'dan'),
  B('HOS', '호', 'minor_prophets', 'hos'),
  B('JOL', '욜', 'minor_prophets', 'joel'),
  B('AMO', '암', 'minor_prophets', 'amos'),
  B('OBA', '옵', 'minor_prophets', 'obad'),
  B('JON', '욘', 'minor_prophets', 'jon', 'jonah'),
  B('MIC', '미', 'minor_prophets', 'mic'),
  B('NAM', '나', 'minor_prophets', 'nah'),
  B('HAB', '합', 'minor_prophets', 'hab'),
  B('ZEP', '습', 'minor_prophets', 'zeph'),
  B('HAG', '학', 'minor_prophets', 'hagg', 'hag'),
  B('ZEC', '슥', 'minor_prophets', 'zech'),
  B('MAL', '말', 'minor_prophets', 'mal'),
  B('MAT', '마', 'gospels', 'matt'),
  B('MRK', '막', 'gospels', 'mark'),
  B('LUK', '눅', 'gospels', 'luke'),
  B('JHN', '요', 'gospels', 'john'),
  B('ACT', '행', 'acts', 'acts'),
  B('ROM', '롬', 'pauline', 'rom'),
  B('1CO', '고전', 'pauline', '1cor'),
  B('2CO', '고후', 'pauline', '2cor'),
  B('GAL', '갈', 'pauline', 'gal'),
  B('EPH', '엡', 'pauline', 'eph'),
  B('PHP', '빌', 'pauline', 'phil'),
  B('COL', '골', 'pauline', 'col'),
  B('1TH', '살전', 'pauline', '1thes', '1thess'),
  B('2TH', '살후', 'pauline', '2thes', '2thess'),
  B('1TI', '딤전', 'pauline', '1tim'),
  B('2TI', '딤후', 'pauline', '2tim'),
  B('TIT', '딛', 'pauline', 'titus'),
  B('PHM', '몬', 'pauline', 'phlm'),
  B('HEB', '히', 'general', 'heb'),
  B('JAS', '약', 'general', 'jas'),
  B('1PE', '벧전', 'general', '1pet'),
  B('2PE', '벧후', 'general', '2pet'),
  B('1JN', '요일', 'general', '1jn', '1john'),
  B('2JN', '요이', 'general', '2jn', '2john'),
  B('3JN', '요삼', 'general', '3jn', '3john'),
  B('JUD', '유', 'general', 'jude'),
  B('REV', '계', 'apocalyptic', 'rev'),
];

export const CANON_BY_ID = new Map(CANON.map((b) => [b.id, b]));

const ALIAS = new Map<string, BookId>();
for (const b of CANON) {
  ALIAS.set(b.id.toLowerCase(), b.id);
  for (const a of b.aliases) ALIAS.set(a, b.id);
}

/** Normalize a source abbreviation like "IChr", "1Chr", "Pr", "Jonah" to a BookId. */
export function bookFromAlias(raw: string): BookId | undefined {
  const s = raw
    .trim()
    .replace(/^III(?=[A-Z])/, '3')
    .replace(/^II(?=[A-Z])/, '2')
    .replace(/^I(?=[A-Z])/, '1')
    .replace(/[\s.]/g, '')
    .toLowerCase();
  return ALIAS.get(s);
}
