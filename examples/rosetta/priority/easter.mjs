// The labels distinguish the computus from the calendar used for
// display. The five columns are Easter, Ascension, Pentecost, Trinity
// and either Corpus Christi (West) or All Saints' Sunday (Orthodox).
// Each date is month * 100 + day. Show both traditions throughout,
// including retrospective feast offsets before their introduction.
const years = [
  ...Array.from({ length: 18 }, (_, i) => (i + 4) * 100),
  ...Array.from({ length: 18 }, (_, i) => (i + 4) * 100 + 1),
  ...Array.from({ length: 11 }, (_, i) => i + 2010),
  1582,
  1583,
  1736,
  1818,
  1943,
  1954,
  1981,
  2038,
  2049,
  2076,
];

// Find the first Sunday strictly after the ecclesiastical full moon
// using UTC calendar arithmetic. For Julian dates shift into the civil
// calendar only for the weekday and for the requested civil display.
export function feasts(year, tradition) {
  const modern = tradition === 0 && year > 1582;
  const century = Math.floor(year / 100);
  const gap = modern ? 0 : century - Math.floor(century / 4) - 2;
  const cycle = year % 19;
  let moon = (19 * cycle + 15) % 30;
  if (modern) {
    moon =
      (moon +
        century -
        Math.floor(century / 4) -
        Math.floor((8 * century + 13) / 25) +
        30) %
      30;
    if (moon === 29 || (moon === 28 && cycle > 10)) {
      moon--;
    }
  }
  const full = new Date(Date.UTC(year, 2, 21 + moon + gap));
  const day = 21 + moon + 7 - full.getUTCDay() + (tradition === 2 ? gap : 0);
  const columns = tradition === 0 ? [0, 39, 49, 56, 60] : [0, 39, 49, 49, 56];
  const dates = columns.map((delta) => {
    const d = new Date(Date.UTC(year, 2, day + delta));
    return (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  });
  const label = [
    'West Julian/Julian',
    'Orthodox Julian/Julian',
    'Orthodox Julian/Gregorian',
  ][tradition];
  return [year, modern ? 'West Gregorian/Gregorian' : label, ...dates].join(
    ' '
  );
}

const inputs = years.flatMap((y) => [
  [y, 0],
  [y, 1],
  [y, 2],
]);
export const easter = {
  pageid: 5187,
  revision: 415867,
  name: 'holidays',
  inputs,
  expected: inputs.map(([year, tradition]) => feasts(year, tradition)),
  javascript: `function spring(day) {
  if (day <= 31) return 300 + day;
  if (day <= 61) return 400 + day - 31;
  if (day <= 92) return 500 + day - 61;
  if (day <= 122) return 600 + day - 92;
  return 700 + day - 122;
}

function holidays(year, mode) {
  const a = year % 19;
  const century = Math.trunc(year / 100);
  const change = century - Math.trunc(century / 4);
  let lunar = 15;
  let solar = 6;
  let label = "West Julian/Julian";
  if (mode === 0 && year > 1582) {
    lunar = 15 + change - Math.trunc((8 * century + 13) / 25);
    solar = 4 + change;
    label = "West Gregorian/Gregorian";
  }
  const d = (19 * a + lunar) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) + 6 * d + solar) % 7;
  let day = 22 + d + e;
  if (mode === 0 && year > 1582 && e === 6 && (d === 29 || (d === 28 && a > 10))) day -= 7;
  let fourth = 56;
  let fifth = 60;
  if (mode !== 0) {
    fourth = 49;
    fifth = 56;
    label = "Orthodox Julian/Julian";
    if (mode === 2) {
      day += change - 2;
      label = "Orthodox Julian/Gregorian";
    }
  }
  return \`\${year} \${label} \${spring(day)} \${spring(day + 39)} \${spring(day + 49)} \${spring(day + fourth)} \${spring(day + fifth)}\`;
}`,
  python: `def spring(day):
    month = 3
    if day > 31:
        day -= 31
        month += 1
        if day > 30:
            day -= 30
            month += 1
            if day > 31:
                day -= 31
                month += 1
                if day > 30:
                    day -= 30
                    month += 1
    return month * 100 + day

def holidays(year, mode):
    a = year % 19
    b = year // 100
    c = year % 100
    label = "West Julian/Julian"
    start = 0
    if mode == 0 and year > 1582:
        label = "West Gregorian/Gregorian"
        adjustment = (b - (b + 8) // 25 + 1) // 3
        h = (19 * a + b - b // 4 - adjustment + 15) % 30
        l = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
        start = 22 + h + l - 7 * ((a + 11 * h + 22 * l) // 451)
    else:
        d = (19 * a + 15) % 30
        start = 22 + d + (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
    end = 60
    trinity = 56
    if mode > 0:
        label = "Orthodox Julian/Julian"
        trinity = 49
        end = 56
        if mode == 2:
            start += b - b // 4 - 2
            label = "Orthodox Julian/Gregorian"
    return f"{year} {label} {spring(start)} {spring(start + 39)} {spring(start + 49)} {spring(start + trinity)} {spring(start + end)}"`,
  go: `func spring(day int) int {
    if day > 122 {
        return 700 + day - 122
    }
    if day > 92 {
        return 600 + day - 92
    }
    if day > 61 {
        return 500 + day - 61
    }
    if day > 31 {
        return 400 + day - 31
    }
    return 300 + day
}

func holidays(year int, mode int) string {
    cycle := year % 19
    c := year / 100
    gap := c - c / 4 - 2
    title := "West Julian/Julian"
    base := 15
    step := 6
    if mode == 0 && year > 1582 {
        base += gap + 2 - (8 * c + 13) / 25
        step += gap
        title = "West Gregorian/Gregorian"
    }
    d := (19 * cycle + base) % 30
    e := (2 * (year % 4) + 4 * (year % 7) + 6 * d + step) % 7
    day := 22 + d + e
    if mode == 0 && year > 1582 {
        if day == 57 || (day == 56 && d == 28 && cycle > 10) {
            day -= 7
        }
    }
    trinity := 56
    last := 60
    if mode != 0 {
        trinity = 49
        last = 56
        title = "Orthodox Julian/Julian"
    }
    if mode == 2 {
        day += gap
        title = "Orthodox Julian/Gregorian"
    }
    return fmt.Sprintf("%v %v %v %v %v %v %v", year, title, spring(day), spring(day + 39), spring(day + 49), spring(day + trinity), spring(day + last))
}`,
  rust: `fn spring(day: i64) -> i64 {
    if day <= 31 {
        return 300 + day;
    }
    if day <= 61 {
        return day + 369;
    }
    if day <= 92 {
        return day + 439;
    }
    if day <= 122 {
        return day + 508;
    }
    return day + 578;
}

fn holidays(year: i64, mode: i64) -> String {
    let a = year % 19;
    let century = year / 100;
    let part = year % 100;
    let mut label = String::from("West Julian/Julian");
    let mut day = 0;
    if year >= 1583 && mode == 0 {
        label = String::from("West Gregorian/Gregorian");
        let correction = (century - (century + 8) / 25 + 1) / 3;
        let h = (19 * a + century - century / 4 - correction + 15) % 30;
        let w = (32 + 2 * (century % 4) + 2 * (part / 4) - h - part % 4) % 7;
        let extra = (a + 11 * h + 22 * w) / 451;
        day = 22 + h + w - extra * 7;
    } else {
        let moon = (19 * a + 15) % 30;
        let wait = (2 * (year % 4) + 4 * (year % 7) + 34 - moon) % 7;
        day = 22 + moon + wait;
    }
    let mut fourth = 56;
    let mut fifth = 60;
    if mode > 0 {
        label = String::from("Orthodox Julian/Julian");
        fourth = 49;
        fifth = 56;
        if mode == 2 {
            day += century - century / 4 - 2;
            label = String::from("Orthodox Julian/Gregorian");
        }
    }
    return format!("{} {} {} {} {} {} {}", year, label, spring(day), spring(day + 39), spring(day + 49), spring(day + fourth), spring(day + fifth));
}`,
};
