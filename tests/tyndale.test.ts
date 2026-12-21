import { describe, expect, it } from 'vitest';
import { htmlToMarkup, normalizeRef, paragraphs } from '../pipeline/lib/tyndale';

describe('Tyndale parser', () => {
  it('normalizes refs, including malformed ranges', () => {
    expect(normalizeRef('Gen.1.22-25')).toBe('GEN.1.22-25');
    expect(normalizeRef('Gen.1.1-2.3')).toBe('GEN.1.1-2.3');
    expect(normalizeRef('IChr.4.4')).toBe('1CH.4.4');
    expect(normalizeRef('Gen.1.3-2')).toBe('GEN.1.3');
    expect(normalizeRef('Obad.1.1-21')).toBe('OBA.1.1-21');
    expect(normalizeRef('Zzz.1.1')).toBeNull();
  });

  it('converts note HTML to markup, dropping the leading verse label', () => {
    const html =
      '<span class="sn-ref"><a href="?bref=Gen.1.1">1:1</a></span> <span class="sn-excerpt">In the beginning</span> see (<a href="?bref=John.1.1-3">John 1:1-3</a>) &#8226; next';
    expect(htmlToMarkup(html)).toBe('*In the beginning* see ([John 1:1-3](ref:JHN.1.1-3))\nnext');
  });

  it('reads paragraphs with extra attributes', () => {
    const p = paragraphs('<p class="sn-text" ts="x">a</p><p class="sn-list-1">b</p>');
    expect(p).toEqual([
      { cls: 'sn-text', text: 'a' },
      { cls: 'sn-list-1', text: 'b' },
    ]);
  });
});
