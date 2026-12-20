import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, it } from 'test-anywhere';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();

// Execute only the reviewed local sources and their literal translations.
function routines(page, name) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const { source, sources } = JSON.parse(readFileSync(file, 'utf8'));
  return Object.entries({ javascript: source, ...sources }).map(
    ([language, code]) => {
      const body =
        language === 'javascript'
          ? code
          : engine.translate(code, language, 'javascript');
      return runInNewContext(`${body}\n${name}`, { console: { log() {} } });
    }
  );
}

describe('calendar conversions', () => {
  it('converts every day of the historical Republican calendar both ways', () => {
    const convert = routines(11417, 'convert');
    const date = new Date(Date.UTC(1792, 8, 22));
    // Advance the calendars together. Stop at 10 Nivôse XIV.
    for (let year = 1; year <= 14; year++) {
      const leap = [3, 7, 11].includes(year);
      const length = year === 14 ? 100 : leap ? 366 : 365;
      for (let i = 0; i < length; i++) {
        const republican =
          year * 10000 + (Math.floor(i / 30) + 1) * 100 + (i % 30) + 1;
        const gregorian = Number(
          date.toISOString().slice(0, 10).replaceAll('-', '')
        );
        for (const change of convert) {
          assert.equal(change(gregorian, 0), republican);
          assert.equal(change(republican, 1), gregorian);
        }
        date.setUTCDate(date.getUTCDate() + 1);
      }
    }
    assert.equal(date.toISOString().slice(0, 10), '1806-01-01');
  });
});
