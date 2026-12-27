import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('마감 임박 표시: 에디토리얼 화면에서 밝은·어두운 테마 모두 강조색, 글자 대비 4.5 이상', () => {
  const rules = [...css.matchAll(/\.ed \.tag\.closing \{ background: (#[0-9a-f]{6}); color: (#[0-9a-f]{6}); \}/g)];
  assert.equal(rules.length, 2);
  for (const [, bg, fg] of rules) {
    const [hi, lo] = [luminance(bg), luminance(fg)].sort((a, b) => b - a);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, `${fg} on ${bg}`);
  }
});
