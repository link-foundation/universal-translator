// Page 12206 uses the GMT correlation (Julian day number 584283).
// Share the task's spellings. The four programs compute day numbers
// and break them into the Calendar Round and Long Count independently.
const days =
  'Imix’ Ik’ Ak’bal K’an Chikchan Kimi Manik’ Lamat Muluk Ok Chuwen Eb Ben Hix Men K’ib’ Kaban Etz’nab’ Kawak Ajaw'.split(
    ' '
  );
const months =
  'Pop Wo’ Sip Sotz’ Sek Xul Yaxk’in Mol Ch’en Yax Sak’ Keh Mak K’ank’in Muwan Pax K’ayab Kumk’u Wayeb’'.split(
    ' '
  );
const labels = (list) => list.map((x) => JSON.stringify(x)).join(', ');
const owned = (list) =>
  list.map((x) => `String::from(${JSON.stringify(x)})`).join(', ');

// The published correspondence gives an independent origin for
// all cycles. Move in whole days using the proleptic civil calendar.
export function calendarRound(year, month, day) {
  const offset =
    (Date.UTC(year, month - 1, day) - Date.UTC(2012, 11, 21)) / 86400000;
  const mod = (x, n) => ((x % n) + n) % n;
  const count = 13 * 144000 + offset;
  const long = [144000, 7200, 360, 20, 1]
    .map((scale, i) => {
      const digit = Math.floor(count / scale);
      if (i === 0) {
        return digit;
      }
      return digit % (scale === 20 ? 18 : 20);
    })
    .join('.');
  const haab = mod(offset + 13 * 20 + 3, 365);
  const number = mod(offset + 3, 13) + 1;
  const lord = mod(offset + 8, 9) + 1;
  const seat = haab % 20 || 'Chum';
  return `${number} ${days[mod(offset - 1, 20)]} ${seat} ${months[Math.floor(haab / 20)]} G${lord} ${long}`;
}

const inputs = [
  [2004, 6, 19],
  [2012, 12, 18],
  [2012, 12, 21],
  [2019, 1, 19],
  [2019, 3, 27],
  [2020, 2, 29],
  [2020, 3, 1],
  [1962, 12, 21],
  [2062, 12, 21],
  [1900, 3, 1],
  [2000, 2, 29],
  [2100, 3, 1],
  [2012, 12, 20],
  [2012, 12, 22],
  [2019, 3, 28],
  [2019, 3, 31],
  [2019, 4, 1],
  [2019, 4, 2],
  [2020, 4, 1],
];

export const mayan = {
  pageid: 12206,
  revision: 417451,
  name: 'maya',
  inputs,
  expected: inputs.map((args) => calendarRound(...args)),
  javascript: `function maya(year, month, day) {
  const sacred = [${labels(days)}];
  const civil = [${labels(months)}];
  let y = year;
  if (month < 3) y -= 1;
  const m = (month + 9) % 12;
  const n = 365 * y + Math.trunc(y / 4) - Math.trunc(y / 100) + Math.trunc(y / 400) + Math.trunc((153 * m + 2) / 5) + day + 1136836;
  const h = (n + 348) % 365;
  let seat = "Chum";
  if (h % 20 !== 0) seat = \`\${h % 20}\`;
  const a = Math.trunc(n / 144000);
  const b = Math.trunc(n / 7200) % 20;
  const c = Math.trunc(n / 360) % 20;
  const d = Math.trunc(n / 20) % 18;
  return \`\${(n + 3) % 13 + 1} \${sacred[(n + 19) % 20]} \${seat} \${civil[Math.trunc(h / 20)]} G\${(n + 8) % 9 + 1} \${a}.\${b}.\${c}.\${d}.\${n % 20}\`;
}`,
  python: `def maya(year, month, day):
    tz = [${labels(days)}]
    months = [${labels(months)}]
    starts = [0,31,59,90,120,151,181,212,243,273,304,334]
    prev = year - 1
    elapsed = prev * 365 + prev // 4 - prev // 100 + prev // 400
    if month > 2 and year % 4 == 0 and (year % 100 != 0 or year % 400 == 0):
        elapsed += 1
    n = 1721426 + elapsed + starts[month - 1] + day - 1 - 584283
    lord = (n - 1) % 9 + 1
    haab = (n - 17) % 365
    date = "Chum"
    if haab % 20 > 0:
        date = f"{haab % 20}"
    short = f"{(n - 10) % 13 + 1} {tz[(n - 1) % 20]} {date} {months[haab // 20]} G{lord}"
    kin = n % 20
    w = n // 20
    tun = w // 18
    katun = tun // 20
    return f"{short} {katun // 20}.{katun % 20}.{tun % 20}.{w % 18}.{kin}"`,
  go: `func maya(year int, month int, day int) string {
    names := []string{${labels(days)}}
    periods := []string{${labels(months)}}
    lengths := []int{31,28,31,30,31,30,31,31,30,31,30,31}
    ordinal := day
    for i := 0; i < month - 1; i++ {
        ordinal += lengths[i]
    }
    y := year - 1
    if month > 2 {
        y = year
    }
    julian := 1721425 + (year - 1) * 365 + y / 4 - y / 100 + y / 400 + ordinal
    count := julian - 584283
    haab := (count + 348) % 365
    name := periods[haab / 20]
    title := fmt.Sprintf("Chum %v", name)
    if haab % 20 > 0 {
        title = fmt.Sprintf("%v %v", haab % 20, name)
    }
    first := (count + 3) % 13 + 1
    second := names[(count + 19) % 20]
    lord := (count + 8) % 9 + 1
    a := count / 144000
    b := count % 144000 / 7200
    c := count % 7200 / 360
    d := count % 360 / 20
    return fmt.Sprintf("%v %v %v G%v %v.%v.%v.%v.%v", first, second, title, lord, a, b, c, d, count % 20)
}`,
  rust: `fn maya(year: i64, month: i64, day: i64) -> String {
    let labels = vec![${owned(days)}];
    let months = vec![${owned(months)}];
    let before = (14 - month) / 12;
    let y = year + 4800 - before;
    let m = month + before * 12 - 3;
    let jd = day + (153 * m + 2) / 5 + y * 365 + y / 4 - y / 100 + y / 400 - 32045;
    let n = jd - 584283;
    let haab = (n + 348) % 365;
    let mut pos = String::from("Chum");
    if haab % 20 != 0 {
        pos = format!("{}", haab % 20);
    }
    let sign = (n + 19) % 20;
    let index = haab / 20;
    let lord = (n + 8) % 9 + 1;
    let round = format!("{} {} {} {} G{}", (n + 3) % 13 + 1, labels[sign as usize], pos, months[index as usize], lord);
    let baktun = n / 144000;
    let katun = n / 7200 % 20;
    let tun = n / 360 % 20;
    let winal = n / 20 % 18;
    return format!("{} {}.{}.{}.{}.{}", round, baktun, katun, tun, winal, n % 20);
}`,
};
