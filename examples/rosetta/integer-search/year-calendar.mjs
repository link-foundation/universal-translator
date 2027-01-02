import { lookup, pack, select } from './packed.mjs';
import { indent } from './primes.mjs';
import { endrow, rows, scalars } from './text-rows.mjs';

const header = 'Su Mo Tu We Th Fr Sa';
const placeholder = '[ART]';

// Build the reference layout with the platform calendar, independently of
// either arithmetic solution. Use three panels on screen or six on paper.
function expectedCalendar(year, width, margin, weekdays) {
  const pad = ' '.repeat(margin);
  const lines = [placeholder];
  for (let first = 0; first < 12; first += width) {
    const columns = Array.from({ length: width }, (_, n) => {
      const month = first + n;
      const title = `${String(month + 1).padStart(2, '0')}/${year}`;
      const weeks = Array(42).fill('  ');
      const start = new Date(Date.UTC(year, month, 1)).getUTCDay();
      const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      for (let d = 1; d <= days; d++) {
        weeks[start + d - 1] = String(d).padStart(2);
      }
      return [
        title.padStart(13).padEnd(20),
        weekdays,
        ...Array.from({ length: 6 }, (_, i) =>
          weeks.slice(i * 7, i * 7 + 7).join(' ')
        ),
      ];
    });
    for (let i = 0; i < 8; i++) {
      lines.push(columns.map((column) => `${pad}${column[i]}${pad}`).join(''));
    }
    lines.push('');
  }
  return rows(...lines);
}

function calendarTask(pageid, revision, width, margin, weekdays) {
  const pairs = weekdays.split(' ').map((word) => pack(scalars(word), 128));
  return {
    pageid,
    revision,
    sqlTemporaries: ['century', 'quotient'],
    expected: expectedCalendar(1969, width, margin, weekdays),
    js: javascript(width, margin, pairs),
    python: python(width, margin, pairs),
  };
}

function javascript(width, margin, pairs) {
  // Carry each month's ending weekday into the next panel.
  const spaces = (size) =>
    'console.log(32);\n'.repeat(size).trimEnd().replace(/^/gmu, '          ');
  return `function calendar(year) {
${rows(placeholder)
  .map((n) => `  console.log(${n});`)
  .join('\n')}
  let previous = year - 1;
  let start = (year + Math.trunc(previous / 4) - Math.trunc(previous / 100) + Math.trunc(previous / 400)) % 7;
  let first = 1;
  while (first <= 12) {
    let weekday = start;
    for (let line = 0; line < 8; line++) {
      weekday = start;
      for (let month = first; month < first + ${width}; month++) {
        let length = 30 + (month + Math.trunc(month / 8)) % 2;
        if (month === 2) {
          length = 28;
          if (year % 400 === 0 || (year % 100 !== 0 && year % 4 === 0)) {
            length = 29;
          }
        }
        if (line === 0) {
${spaces(6 + margin)}
          console.log(48 + Math.trunc(month / 10));
          console.log(48 + month % 10);
          console.log(47);
          console.log(48 + Math.trunc(year / 1000));
          console.log(48 + Math.trunc(year / 100) % 10);
          console.log(48 + Math.trunc(year / 10) % 10);
          console.log(48 + year % 10);
${spaces(7 + margin)}
        } else {
${spaces(margin)}
          for (let col = 0; col < 7; col++) {
            if (col > 0) {
              console.log(32);
            }
            if (line === 1) {
              let packed = 0;
${select('col', pairs).replace(/^/gmu, '              ')}
              console.log(packed % 128);
              console.log(Math.trunc(packed / 128));
            } else {
              let day = 7 * (line - 2) + col - weekday + 1;
              if (day < 1 || day > length) {
                console.log(32);
                console.log(32);
              } else {
                if (day < 10) {
                  console.log(32);
                  console.log(48 + day);
                } else {
                  console.log(48 + Math.trunc(day / 10));
                  console.log(48 + day % 10);
                }
              }
            }
          }
${spaces(margin)}
        }
        weekday = (weekday + length) % 7;
      }
      console.log(${endrow});
    }
    start = weekday;
    first += ${width};
    console.log(${endrow});
  }
}
calendar(1969);`;
}

function python(width, margin, pairs) {
  // Calculate each month's boundaries from March of the previous year.
  // The 153-day blocks account for the alternating 31 and 30 day months.
  return `year = 1969
${rows(placeholder)
  .map((n) => `symbol = ${n}\nprint(symbol)`)
  .join('\n')}
space = 32
newline = ${endrow}
first = 1
while first <= 12:
    line = 0
    while line < 8:
        month = first
        stop = first + ${width}
        while month < stop:
            if line == 0:
                pad = 0
                while pad < ${6 + margin}:
                    print(space)
                    pad = pad + 1
                title = month * 10000
                title = title + year
                place = 100000
                while place > 0:
                    if place == 1000:
                        slash = 47
                        print(slash)
                    quotient = title // place
                    digit = quotient % 10
                    digit = digit + 48
                    print(digit)
                    place = place // 10
                pad = 0
                while pad < ${7 + margin}:
                    print(space)
                    pad = pad + 1
            if line > 0:
${indent(Array(margin).fill('print(space)').join('\n'), 4)}
                march = month + 9
                prior = year - 1
                if month > 2:
                    march = month - 3
                    prior = year
                offset = march * 153
                offset = offset + 2
                before = offset // 5
                offset = offset + 153
                length = offset // 5
                length = length - before
                if month == 2:
                    length = 28
                    rest = year % 4
                    if rest == 0:
                        length = 29
                    rest = year % 100
                    if rest == 0:
                        length = 28
                    rest = year % 400
                    if rest == 0:
                        length = 29
                offset = prior // 4
                offset = offset + prior
                century = prior // 100
                offset = offset - century
                century = prior // 400
                offset = offset + century
                offset = offset + before
                offset = offset + 3
                offset = offset % 7
                day = line - 2
                day = day * 7
                day = day - offset
                col = 0
                while col < 7:
                    if col > 0:
                        print(space)
                    day = day + 1
                    left = space
                    right = space
                    if line == 1:
                        packed = 0
${indent(lookup('col', pairs), 6)}
                        left = packed % 128
                        right = packed // 128
                    if day > 0:
                        if day <= length:
                            if day > 9:
                                left = day // 10
                                left = left + 48
                            right = day % 10
                            right = right + 48
                    print(left)
                    print(right)
                    col = col + 1
${indent(Array(margin).fill('print(space)').join('\n'), 4)}
            month = month + 1
        print(newline)
        line = line + 1
    print(newline)
    first = first + ${width}`;
}

export const yearCalendar = calendarTask(7198, 420020, 3, 2, header);
// The uppercase Fortran submission in ../calendar.f90 prints the same grid
// as these comparison programs after decoding the scalar rows.
export const linePrinter = calendarTask(
  7210,
  416375,
  6,
  1,
  header.toUpperCase()
);
