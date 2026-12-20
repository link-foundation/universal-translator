// Encode dates as year * 10000 + month * 100 + day. Republican
// month 13 numbers the complementary days, ending in Revolution Day
// in years III, VII and XI. Outside the historical interval return 0.
const examples = [
  [17920922, 10101],
  [17950520, 30901],
  [17990715, 71027],
  [18030923, 111306],
  [18051231, 140410],
  [17950922, 31306],
  [17990922, 71306],
  [17960229, 40610],
  [18000301, 80610],
  [18050922, 131305],
  [18050923, 140101],
];
const rejected = [
  [17920921, 0],
  [18060101, 0],
  [18000229, 0],
  [17991301, 0],
  [21306, 1],
  [70030, 1],
  [140411, 1],
  [31500, 1],
];
export const republican = {
  pageid: 11417,
  revision: 419750,
  name: 'convert',
  inputs: [
    ...examples.flatMap(([g, r]) => [
      [g, 0],
      [r, 1],
    ]),
    ...rejected,
  ],
  expected: [...examples.flatMap(([g, r]) => [r, g]), ...rejected.map(() => 0)],
  javascript: `function days(y, m, system) {
  if (system === 1) {
    if (m < 13) return 30;
    if (y % 4 === 3) return 6;
    return 5;
  }
  if (m === 2) {
    if (y % 4 === 0 && y !== 1800) return 29;
    return 28;
  }
  if (m === 4 || m === 6 || m === 9 || m === 11) return 30;
  return 31;
}

function convert(stamp, origin) {
  if (origin === 0 && (stamp < 17920922 || stamp > 18051231)) return 0;
  if (origin === 1 && (stamp < 10101 || stamp > 140410)) return 0;
  const year = Math.trunc(stamp / 10000);
  const month = Math.trunc(stamp / 100) % 100;
  const day = stamp % 100;
  if (month < 1 || month > 12 + origin || day < 1 || day > days(year, month, origin)) return 0;
  let y = 1792;
  let m = 9;
  let pos = day - 22;
  if (origin === 1) {
    y = 1;
    m = 1;
    pos = day - 1;
  }
  while (y < year || m < month) {
    pos += days(y, m, origin);
    m++;
    if (m > 12 + origin) {
      m = 1;
      y++;
    }
  }
  const target = 1 - origin;
  y = 1;
  m = 1;
  if (target === 0) {
    y = 1792;
    m = 9;
    pos += 21;
  }
  while (pos >= days(y, m, target)) {
    pos -= days(y, m, target);
    m++;
    if (m > 12 + target) {
      m = 1;
      y++;
    }
  }
  return 10000 * y + 100 * m + pos + 1;
}`,
  python: `def days(year, month, system):
    if system == 1:
        if month <= 12:
            return 30
        if year == 3 or year == 7 or year == 11:
            return 6
        return 5
    if month == 2:
        if year % 4 == 0 and year % 100 != 0:
            return 29
        return 28
    if month == 4 or month == 6 or month == 9 or month == 11:
        return 30
    return 31

def convert(stamp, origin):
    if origin == 0 and (stamp < 17920922 or stamp > 18051231):
        return 0
    if origin == 1 and (stamp < 10101 or stamp > 140410):
        return 0
    year = stamp // 10000
    month = stamp // 100 % 100
    day = stamp % 100
    if month < 1 or month > 12 + origin or day < 1 or day > days(year, month, origin):
        return 0
    offset = day
    if origin == 0:
        offset -= 265
    for m in range(1, month):
        offset += days(year, m, origin)
    first = 1792
    if origin == 1:
        first = 1
    for y in range(first, year):
        if origin == 1:
            offset += 360 + days(y, 13, origin)
        else:
            offset += 337 + days(y, 2, origin)
    target = 1 - origin
    dest = 1
    if target == 0:
        dest = 1792
        offset += 265
    slot = 1
    while offset > days(dest, slot, target):
        offset -= days(dest, slot, target)
        slot += 1
        if slot > 12 + target:
            dest += 1
            slot = 1
    return dest * 10000 + slot * 100 + offset`,
  go: `func days(y int, m int, style int) int {
    if style == 1 {
        if m != 13 {
            return 30
        }
        if y % 4 == 3 {
            return 6
        }
        return 5
    }
    if m == 2 {
        if y % 4 == 0 && y != 1800 {
            return 29
        }
        return 28
    }
    if m == 4 || m == 6 || m == 9 || m == 11 {
        return 30
    }
    return 31
}

func convert(stamp int, origin int) int {
    if origin == 0 && (stamp < 17920922 || stamp > 18051231) {
        return 0
    }
    if origin == 1 && (stamp < 10101 || stamp > 140410) {
        return 0
    }
    year := stamp / 10000
    month := stamp / 100 % 100
    day := stamp % 100
    if day < 1 || month < 1 || month > 12 + origin || day > days(year, month, origin) {
        return 0
    }
    count := 0
    if origin == 0 {
        count = (year - 1792) * 365 + (year - 1789) / 4 - 265
        if year > 1800 {
            count--
        }
    } else {
        count = (year - 1) * 365 + year / 4
    }
    for k := 1; k < month; k++ {
        count += days(year, k, origin)
    }
    count += day
    style := 1 - origin
    y := 1
    m := 1
    if style == 0 {
        y = 1792
        count += 265
    }
    for count > days(y, m, style) {
        count -= days(y, m, style)
        m++
        if m == 13 + style {
            m = 1
            y++
        }
    }
    return 10000 * y + 100 * m + count
}`,
  rust: `fn days(y: i64, m: i64, style: i64) -> i64 {
    if style == 1 {
        if m < 13 {
            return 30;
        }
        if y == 3 || y == 7 || y == 11 {
            return 6;
        }
        return 5;
    }
    if m == 2 {
        if y % 4 == 0 && y % 100 != 0 {
            return 29;
        }
        return 28;
    }
    if m == 4 || m == 6 || m == 9 || m == 11 {
        return 30;
    }
    return 31;
}

fn convert(stamp: i64, origin: i64) -> i64 {
    if origin == 0 && (stamp < 17920922 || stamp > 18051231) {
        return 0;
    }
    if origin == 1 && (stamp < 10101 || stamp > 140410) {
        return 0;
    }
    let y = stamp / 10000;
    let m = stamp / 100 % 100;
    let d = stamp % 100;
    if m == 0 || m > 12 + origin || d == 0 || d > days(y, m, origin) {
        return 0;
    }
    let mut serial = d;
    let mut base = 1;
    if origin == 0 {
        base = 1792;
        serial -= 265;
    }
    let mut yr = base;
    while yr < y {
        if origin == 0 {
            serial += 337 + days(yr, 2, origin);
        } else {
            serial += 360 + days(yr, 13, origin);
        }
        yr += 1;
    }
    let mut part = 1;
    while part < m {
        serial += days(y, part, origin);
        part += 1;
    }
    let target = 1 - origin;
    let mut dest = 1;
    let mut slot = 1;
    if target == 0 {
        dest = 1792;
        serial += 265;
    }
    while serial > days(dest, slot, target) {
        serial -= days(dest, slot, target);
        slot += 1;
        if slot > 12 + target {
            dest += 1;
            slot = 1;
        }
    }
    return dest * 10000 + slot * 100 + serial;
}`,
};
