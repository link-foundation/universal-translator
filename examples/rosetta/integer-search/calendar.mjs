import { sequence, indent } from './primes.mjs';

// UTC calendar queries supply the oracle. Neither solution uses Date.
const weekday = (year, month, day) =>
  new Date(Date.UTC(year, month - 1, day)).getUTCDay();

const leaps = `extra = 0
residue = year % 4
if residue == 0:
    extra = 1
residue = year % 100
if residue == 0:
    extra = 0
residue = year % 400
if residue == 0:
    extra = 1`;

// December 25 and the following January 1 are a week apart.
const christmas = {
  pageid: 1581,
  revision: 420416,
  expected: sequence(114, 2008).filter((year) => weekday(year, 12, 25) === 0),
  js: `for (let year = 2008; year <= 2121; year++) {
  const leapDays = Math.trunc(year / 4) - Math.trunc(year / 100) + Math.trunc(year / 400);
  if ((year + leapDays + 1) % 7 === 0) {
    console.log(year);
  }
}`,
  // January 1, 2008 was a Tuesday.
  python: `year = 2008
day = 2
while year <= 2121:
${indent(leaps)}
    day = day + extra
    day = day + 1
    day = day % 7
    if day == 0:
        print(year)
    year = year + 1`,
};

const holiday = {
  pageid: 14030,
  revision: 420687,
  expected: [weekday(2021, 12, 25), weekday(2022, 1, 1)],
  // Count complete days from Monday, January 1, year 1.
  js: `for (let year = 2021; year <= 2022; year++) {
  const prior = year - 1;
  let ordinal = 1;
  if (year === 2021) {
    ordinal = 359;
  }
  const total = prior * 365 + Math.trunc(prior / 4) - Math.trunc(prior / 100) + Math.trunc(prior / 400);
  console.log((total + ordinal) % 7);
}`,
  // Advance from Saturday, January 1, 2000 to December 25, 2021.
  python: `day = 6
year = 2000
while year < 2022:
${indent(leaps)}
    day = day + extra
    day = day + 365
    year = year + 1
day = day - 7
endday = day + 7
while day <= endday:
    result = day % 7
    print(result)
    day = day + 7`,
};

// Every ISO week belongs to the year containing its Thursday. A full
// Gregorian cycle tests both sides of the century exceptions.
const longYear = {
  pageid: 12692,
  revision: 419948,
  expected: sequence(400, 2000).filter((year) => {
    const first = 1 + ((11 - weekday(year, 1, 1)) % 7);
    return (
      new Date(Date.UTC(year, 0, first + 52 * 7)).getUTCFullYear() === year
    );
  }),
  js: `function longYear(year) {
  const prior = year - 1;
  const start = prior + Math.trunc(prior / 4) - Math.trunc(prior / 100) + Math.trunc(prior / 400) + 1;
  const end = year + Math.trunc(year / 4) - Math.trunc(year / 100) + Math.trunc(year / 400);
  if (start % 7 === 4 || end % 7 === 4) {
    return 1;
  }
  return 0;
}

for (let y = 2000; y < 2400; y++) {
  if (longYear(y) === 1) {
    console.log(y);
  }
}`,
  // The Monday of the week containing January 4 starts ISO week one.
  // January 4, 2000 was one day past Monday.
  python: `year = 2000
offset = 1
while year < 2400:
${indent(leaps)}
    days = 365 + extra
    span = days + offset
    offset = span % 7
    weeks = span // 7
    if weeks == 53:
        print(year)
    year = year + 1`,
};

// For March-based month m, floor((153*m+2)/5) counts days from March 1.
// Use the first day of the following month, and step back 1 to 7 days.
const monthStart = `  let m = month - 1;
  let y = year;
  if (m < 2) {
    m += 12;
    y--;
  }
  const start = Math.trunc((153 * (m - 2) + 2) / 5);
  let length = Math.trunc((153 * (m - 1) + 2) / 5) - start;
  if (month === 2) {
    length = 28;
    if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) {
      length++;
    }
  }
  const first = y + Math.trunc(y / 4) - Math.trunc(y / 100) + Math.trunc(y / 400) + 3 + start;
`;

function lastWeekday(pageid, revision, year, target) {
  return {
    pageid,
    revision,
    expected: sequence(12).map((month) => {
      let day = 31;
      while (
        new Date(Date.UTC(year, month - 1, day)).getUTCMonth() !== month - 1 ||
        weekday(year, month, day) !== target
      ) {
        day--;
      }
      return year * 10000 + month * 100 + day;
    }),
    js: `const year = ${year};
for (let month = 1; month <= 12; month++) {
${monthStart}  const back = (first + length - 1 + ${7 - target}) % 7;
  console.log(year * 10000 + month * 100 + length - back);
}`,
    // Track the first occurrence in each month, then advance by full weeks.
    // The change in Gregorian leap-day counts since the prior year
    // gives February's extra day without branching on a fixed year.
    python: `year = ${year}
prior = year - 1
fourths = prior // 4
centuries = prior // 100
cycles = prior // 400
first = year + fourths
first = first - centuries
first = first + cycles
first = first % 7
extra = year // 4
extra = extra - fourths
extra = extra + centuries
extra = extra - cycles
centuries = year // 100
cycles = year // 400
extra = extra - centuries
extra = extra + cycles
month = 1
while month <= 12:
    parity = month
    if month > 7:
        parity = parity + 1
    odd = parity % 2
    length = 30 + odd
    if month == 2:
        length = 28 + extra
    delta = ${7 + target} - first
    delta = delta % 7
    day = delta + 1
    nextday = day + 7
    while nextday <= length:
        day = nextday
        nextday = day + 7
    answer = year * 100
    answer = answer + month
    answer = answer * 100
    answer = answer + day
    print(answer)
    first = first + length
    first = first % 7
    month = month + 1`,
  };
}

export const calendar = [
  christmas,
  holiday,
  longYear,
  lastWeekday(8020, 419993, 2012, 5),
  lastWeekday(9457, 419982, 2013, 0),
];

// A fifth Friday, Saturday and Sunday can only fall on days 29, 30 and 31.
const weekends = [];
let missing = 0;
for (const year of sequence(201, 1900)) {
  const size = weekends.length;
  for (const month of sequence(12)) {
    if (
      new Date(Date.UTC(year, month, 0)).getUTCDate() === 31 &&
      weekday(year, month, 29) === 5
    ) {
      weekends.push(year * 100 + month);
    }
  }
  if (size === weekends.length) {
    missing++;
  }
}
calendar.push({
  pageid: 6046,
  revision: 419990,
  expected: [...weekends, weekends.length, missing],
  js: `let count = 0;
let missing = 0;
for (let year = 1900; year <= 2100; year++) {
  let found = 0;
  for (let month = 1; month <= 12; month++) {
${monthStart}    if (length === 31 && first % 7 === 5) {
      console.log(year * 100 + month);
      count++;
      found = 1;
    }
  }
  if (found === 0) {
    missing++;
  }
}
console.log(count);
console.log(missing);`,
  // Track the weekday of each month's last day from December 31, 1899.
  python: `finalday = 0
year = 1900
total = 0
emptyyears = 0
while year <= 2100:
${indent(leaps)}
    previous = total
    month = 1
    while month <= 12:
        index = month
        if month > 7:
            index = index + 1
        odd = index % 2
        days = 30 + odd
        if month == 2:
            days = 28 + extra
        finalday = finalday + days
        finalday = finalday % 7
        if finalday == 0:
            if days == 31:
                stamp = year * 100
                stamp = stamp + month
                print(stamp)
                total = total + 1
        month = month + 1
    if total == previous:
        emptyyears = emptyyears + 1
    year = year + 1
print(total)
print(emptyyears)`,
});

function nthWeekday(year, month, target, position) {
  const days = sequence(new Date(Date.UTC(year, month, 0)).getUTCDate());
  const day = days.filter((d) => weekday(year, month, d) === target)[
    position - 1
  ];
  return day ? year * 10000 + month * 100 + day : 0;
}

calendar.push({
  pageid: 22193,
  revision: 420863,
  expected: [
    ...sequence(10, 2020).flatMap((year) => [
      nthWeekday(year, 10, 1, 2),
      nthWeekday(year, 11, 4, 4),
    ]),
    nthWeekday(2030, 2, 0, 5),
  ],
  js: `function occurrence(year, month, target, position) {
${monthStart}  const day = 1 + (target + 7 - first % 7) % 7 + (position - 1) * 7;
  if (day > length) {
    return 0;
  }
  return year * 10000 + month * 100 + day;
}

for (let i = 0; i <= 20; i++) {
  let selected = 10;
  let weekday = 1;
  let nth = 2;
  if (i % 2 === 1) {
    selected = 11;
    weekday = 4;
    nth = 4;
  }
  if (i === 20) {
    selected = 2;
    weekday = 0;
    nth = 5;
  }
  console.log(occurrence(2020 + Math.trunc(i / 2), selected, weekday, nth));
}`,
  // Walk each requested month a day at a time from Wednesday, January 1, 2020.
  python: `index = 0
while index <= 20:
    year = index // 2
    year = year + 2020
    month = 10
    needed = 2
    target = 1
    offset = 273
    days = 31
    residue = index % 2
    if residue == 1:
        month = 11
        needed = 4
        target = 4
        offset = 304
        days = 30
    if index == 20:
        month = 2
        needed = 5
        target = 0
        offset = 31
        days = 28
    residue = year % 4
    if month > 2:
        if residue == 0:
            offset = offset + 1
    elapsed = year - 2020
    leaps = elapsed + 3
    leaps = leaps // 4
    number = elapsed + 3
    number = number + leaps
    number = number + offset
    day = 1
    answer = 0
    while day <= days:
        current = number % 7
        if current == target:
            needed = needed - 1
            if needed == 0:
                stamp = year * 100
                stamp = stamp + month
                stamp = stamp * 100
                answer = stamp + day
        day = day + 1
        number = number + 1
    print(answer)
    index = index + 1`,
});

// Construct each month/day directly from the digits of its year. The
// independent program scans only dates with a day ending in 2.
const mirrored = [];
for (let year = 2021; year <= 2200 && mirrored.length < 15; year++) {
  for (let month = 0; month < 12; month++) {
    for (const day of [2, 12, 22]) {
      const date = new Date(Date.UTC(year, month, day));
      const digits = date.toISOString().slice(0, 10).replaceAll('-', '');
      if ([...digits].reverse().join('') === digits) {
        mirrored.push(Number(digits));
      }
    }
  }
}
calendar.push({
  pageid: 12720,
  revision: 420574,
  expected: mirrored,
  js: `let count = 0;
for (let year = 2021; count < 15; year++) {
  let month = year % 10 * 10 + Math.trunc(year / 10) % 10;
  let day = Math.trunc(year / 100) % 10 * 10 + Math.trunc(year / 1000);
  let length = 31;
  if (month === 2) {
    length = 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    length = 30;
  }
  if (month > 0 && month <= 12 && day <= length) {
    console.log(year * 10000 + month * 100 + day);
    count++;
  }
}`,
  python: `year = 2021
found = 0
while found < 15:
    month = 1
    while month <= 12:
        day = 2
        while day <= 22:
            suffix = month * 100
            suffix = suffix + day
            reverse = 0
            remaining = suffix
            count = 4
            while count > 0:
                digit = remaining % 10
                reverse = reverse * 10
                reverse = reverse + digit
                remaining = remaining // 10
                count = count - 1
            if reverse == year:
                stamp = year * 10000
                stamp = stamp + suffix
                print(stamp)
                found = found + 1
            day = day + 10
        month = month + 1
    year = year + 1`,
});

// Offset zero denotes January 1 of the leap year 0000. Exercise the
// century exception, leap day, year rollover and both ends of the cycle.
const offsets = [0, 58, 59, 60, 365, 366, 36524, 36525, 36583, 36584, 146096];
const epoch = Date.parse('0000-01-01T00:00:00Z');
calendar.push({
  pageid: 21609,
  revision: 420648,
  expected: offsets.map((days) =>
    Number(
      new Date(epoch + 86400000 * days)
        .toISOString()
        .slice(0, 10)
        .replaceAll('-', '')
    )
  ),
  js: `function ordinal(offset) {
  let year = 0;
  let month = 1;
  let length = 0;
  while (offset >= length) {
    offset -= length;
    if (month > 12) {
      year++;
      month = 1;
    }
    length = 31;
    if (month === 4 || month === 6 || month === 9 || month === 11) {
      length = 30;
    }
    if (month === 2) {
      length = 28;
      if (year % 4 === 0 && (year % 100 !== 0 || year === 0)) {
        length++;
      }
    }
    month++;
  }
  return year * 10000 + (month - 1) * 100 + offset + 1;
}

for (let index = 0; index < ${offsets.length}; index++) {
  let days = 0;
${offsets
  .slice(1)
  .map((value, i) => `  if (index === ${i + 1}) { days = ${value}; }`)
  .join('\n')}
  console.log(ordinal(days));
}`,
  // Move the start to March, then use 400-year and 153-day blocks.
  python: `index = 0
while index < ${offsets.length}:
    days = 0
${offsets
  .slice(1)
  .map((value, i) => `    if index == ${i + 1}:\n        days = ${value}`)
  .join('\n')}
    days = days + 146037
    remainder = days % 146097
    a = remainder // 1460
    b = remainder // 36524
    c = remainder // 146096
    y = remainder - a
    y = y + b
    y = y - c
    y = y // 365
    a = y * 365
    b = y // 4
    c = y // 100
    d = remainder - a
    d = d - b
    d = d + c
    m = d * 5
    m = m + 2
    m = m // 153
    a = m * 153
    a = a + 2
    a = a // 5
    d = d - a
    d = d + 1
    m = m + 3
    if m > 12:
        m = m - 12
        y = y + 1
    y = y % 400
    result = y * 100
    result = result + m
    result = result * 100
    result = result + d
    print(result)
    index = index + 1`,
});

// Conway's anchors. The independent program uses the century anchor,
// groups of twelve years and the residual years within each group.
const dates = [
  18000106, 18750329, 19151207, 19701223, 20430514, 20770212, 21010402,
];
calendar.push({
  pageid: 13654,
  revision: 418273,
  expected: dates.map((n) =>
    weekday(Math.trunc(n / 10000), Math.trunc(n / 100) % 100, n % 100)
  ),
  js: `function doomsday(date) {
  const year = Math.trunc(date / 10000);
  const month = Math.trunc(date / 100) % 100;
  const day = date % 100;
  const anchor = (2 + 5 * (year % 4) + 4 * (year % 100) + 6 * (year % 400)) % 7;
  let reference = month;
  if (month <= 2) {
    reference = 3 + 4 * (month - 1);
    if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) {
      reference++;
    }
  }
  if (month === 3) { reference = 7; }
  if (month === 5 || month === 7) { reference += 4; }
  if (month === 9 || month === 11) { reference -= 4; }
  return (anchor + 14 + day - reference) % 7;
}

for (let index = 0; index < ${dates.length}; index++) {
  let value = ${dates[0]};
${dates
  .slice(1)
  .map((value, i) => `  if (index === ${i + 1}) { value = ${value}; }`)
  .join('\n')}
  console.log(doomsday(value));
}`,
  // January 31, February 28 and March 14 are anchors in every
  // requested year. For the other inputs use April 4, May 2, December 5.
  python: `index = 0
while index < 7:
    year = 1800
    delta = 6 - 31
    if index == 1:
        year = 1875
        delta = 29 - 14
    if index == 2:
        year = 1915
        delta = 7 - 5
    if index == 3:
        year = 1970
        delta = 23 - 5
    if index == 4:
        year = 2043
        delta = 14 - 2
    if index == 5:
        year = 2077
        delta = 12 - 28
    if index == 6:
        year = 2101
        delta = 2 - 4
    century = year // 100
    century = century % 4
    anchor = century * 5
    anchor = anchor + 2
    part = year % 100
    dozen = part // 12
    rest = part % 12
    leap = rest // 4
    day = anchor + dozen
    day = day + rest
    day = day + leap
    day = day + 28
    day = day + delta
    day = day % 7
    print(day)
    index = index + 1`,
});
