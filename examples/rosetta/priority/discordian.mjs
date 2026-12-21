// The intercalary day sits outside both the week and the season count.
// Use a fixed common year for the expected ordinal on either side.
const weekdays = [
  'Sweetmorn',
  'Boomtime',
  'Pungenday',
  'Prickle-Prickle',
  'Setting Orange',
];
const seasons = [
  'Chaos',
  'Discord',
  'Confusion',
  'Bureaucracy',
  'The Aftermath',
];

export function discordianDate(year, month, day) {
  const name = year + 1166;
  if (month === 2 && day === 29) {
    return `St. Tib's Day, YOLD ${name}`;
  }
  const n = (Date.UTC(2001, month - 1, day) - Date.UTC(2001, 0, 1)) / 86400000;
  return `${weekdays[n % 5]}, ${(n % 73) + 1} ${seasons[Math.floor(n / 73)]}, YOLD ${name}`;
}

const inputs = [
  [1900, 2, 28],
  [1900, 3, 1],
  [2000, 2, 28],
  [2000, 2, 29],
  [2000, 3, 1],
  [2012, 2, 29],
  [2100, 3, 1],
  [2400, 2, 29],
  ...[2023, 2024].flatMap((year) =>
    [
      [1, 1],
      [3, 14],
      [3, 15],
      [5, 26],
      [5, 27],
      [8, 7],
      [8, 8],
      [10, 19],
      [10, 20],
      [12, 31],
    ].map(([m, d]) => [year, m, d])
  ),
];

const names = (values) => values.map((v) => JSON.stringify(v)).join(', ');
const owned = (values) =>
  values.map((v) => `String::from(${JSON.stringify(v)})`).join(', ');

export const discordian = {
  pageid: 5331,
  revision: 420537,
  name: 'discordian',
  inputs,
  expected: inputs.map((args) => discordianDate(...args)),
  javascript: `function discordian(year, month, day) {
  const yold = year + 1166;
  if (month === 2 && day === 29) return \`St. Tib's Day, YOLD \${yold}\`;
  const starts = [0,31,59,90,120,151,181,212,243,273,304,334];
  const week = [${names(weekdays)}];
  const cycle = [${names(seasons)}];
  const n = starts[month - 1] + day - 1;
  return \`\${week[n % 5]}, \${n % 73 + 1} \${cycle[Math.trunc(n / 73)]}, YOLD \${yold}\`;
}`,
  python: `def discordian(year, month, day):
    if day == 29 and month == 2:
        return f"St. Tib's Day, YOLD {year + 1166}"
    lengths = [31,28,31,30,31,30,31,31,30,31,30,31]
    position = day - 1
    for i in range(month - 1):
        position += lengths[i]
    days = [${names(weekdays)}]
    seasons = [${names(seasons)}]
    season = position // 73
    number = position - 73 * season + 1
    return f"{days[position % 5]}, {number} {seasons[season]}, YOLD {year + 1166}"`,
  go: `func discordian(year int, month int, day int) string {
    y := year + 1166
    if month == 2 && day == 29 {
        return fmt.Sprintf("St. Tib's Day, YOLD %v", y)
    }
    ord := day - 1
    if month == 2 {
        ord += 31
    }
    if month > 2 {
        ord += 59 + (153 * (month - 3) + 2) / 5
    }
    days := []string{${names(weekdays)}}
    parts := []string{${names(seasons)}}
    return fmt.Sprintf("%v, %v %v, YOLD %v", days[ord % 5], ord % 73 + 1, parts[ord / 73], y)
}`,
  rust: `fn discordian(year: i64, month: i64, day: i64) -> String {
    if month == 2 && day == 29 {
        return format!("St. Tib's Day, YOLD {}", year + 1166);
    }
    let offsets = vec![0,31,59,90,120,151,181,212,243,273,304,334];
    let weekdays = vec![${owned(weekdays)}];
    let seasons = vec![${owned(seasons)}];
    let n = day + offsets[(month - 1) as usize] - 1;
    let weekday = n % 5;
    let season = n / 73;
    let date = n % 73 + 1;
    return format!("{}, {} {}, YOLD {}", weekdays[weekday as usize], date, seasons[season as usize], year + 1166);
}`,
};
