import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, it } from 'test-anywhere';
import { discordianDate } from '../../examples/rosetta/priority/discordian.mjs';
import { feasts } from '../../examples/rosetta/priority/easter.mjs';
import { calendarRound } from '../../examples/rosetta/priority/mayan.mjs';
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
  it('converts every date within 50 years of the Mayan rollover', () => {
    const convert = routines(12206, 'maya');
    assert.equal(
      calendarRound(2012, 12, 21),
      '4 Ajaw 3 K’ank’in G9 13.0.0.0.0'
    );
    assert.ok(calendarRound(2012, 12, 20).endsWith('12.19.19.17.19'));
    assert.ok(calendarRound(2019, 3, 27).includes(' Chum Wayeb’ '));
    assert.ok(calendarRound(2019, 4, 1).includes(' Chum Pop '));
    assert.ok(calendarRound(2019, 4, 2).includes(' 1 Pop '));
    assert.ok(calendarRound(2020, 4, 1).includes(' 1 Pop '));
    const date = new Date(Date.UTC(1962, 11, 21));
    const end = Date.UTC(2062, 11, 21);
    while (date.valueOf() <= end) {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth() + 1;
      const day = date.getUTCDate();
      const expected = calendarRound(year, month, day);
      for (const calendar of convert) {
        assert.equal(calendar(year, month, day), expected);
      }
      date.setUTCDate(day + 1);
    }
  });

  it('keeps weeks and seasons aligned over a full Gregorian cycle', () => {
    const convert = routines(5331, 'discordian');
    assert.equal(discordianDate(2000, 1, 1), 'Sweetmorn, 1 Chaos, YOLD 3166');
    assert.equal(discordianDate(2000, 2, 29), "St. Tib's Day, YOLD 3166");
    assert.equal(
      discordianDate(2000, 3, 1),
      'Setting Orange, 60 Chaos, YOLD 3166'
    );
    const date = new Date(Date.UTC(1900, 0, 1));
    for (let i = 0; i < 146097; i++) {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth() + 1;
      const day = date.getUTCDate();
      const expected = discordianDate(year, month, day);
      for (const calendar of convert) {
        assert.equal(calendar(year, month, day), expected);
      }
      date.setUTCDate(day + 1);
    }
    assert.equal(date.valueOf(), Date.UTC(2300, 0, 1));
  });

  it('finds Easter and the movable feasts across the calendar reform', () => {
    const holidays = routines(5187, 'holidays');
    assert.equal(
      feasts(1736, 2),
      '1736 Orthodox Julian/Gregorian 506 614 624 624 701'
    );
    assert.equal(feasts(400, 0), '400 West Julian/Julian 401 510 520 527 531');
    assert.equal(
      feasts(2100, 0),
      '2100 West Gregorian/Gregorian 328 506 516 523 527'
    );
    assert.equal(
      feasts(2100, 2),
      '2100 Orthodox Julian/Gregorian 502 610 620 620 627'
    );
    for (const [year, mode, date] of [
      [800, 0, '419'],
      [1200, 0, '409'],
      [2000, 0, '423'],
      [2000, 2, '430'],
      [2020, 0, '412'],
      [2020, 2, '419'],
    ]) {
      assert.equal(feasts(year, mode).split(' ')[3], date);
    }
    for (let year = 400; year <= 2101; year++) {
      for (const mode of [0, 1, 2]) {
        const expected = feasts(year, mode);
        for (const calendar of holidays) {
          assert.equal(calendar(year, mode), expected);
        }
      }
    }
  });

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
    assert.equal(date.valueOf(), Date.UTC(1806, 0, 1));
  });
});
