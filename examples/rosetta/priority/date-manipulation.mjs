import { withText } from './strings.mjs';

// The input says EST (UTC−05:00). The output uses UTC, so the elapsed
// twelve hours across the March transition never depend on the host clock.
const inputs = [
  'March 7 2009 7:30pm EST',
  'February 28 1900 11:59pm EST',
  'February 28 2000 7:00am EST',
  'February 29 2024 12:00pm EST',
  'December 31 2025 11:09pm EST',
  'April 30 2026 6:59am EST',
  'April 30 2026 7:00am EST',
  'January 1 1999 12:01am EST',
  'May 11 2023 1:15pm EST',
  'June 30 2023 8:00am EST',
  'July 31 2023 9:17am EST',
  'August 31 2023 11:55am EST',
  'September 30 2023 10:50pm EST',
  'October 31 2023 2:30pm EST',
  'November 30 2023 3:40pm EST',
];
const months =
  'January February March April May June July August September October November December'.split(
    ' '
  );
function later(text) {
  const [, month, day, year, hour, minute, half] =
    /^(\w+) (\d+) (\d{4}) (\d+):(\d\d)([ap])m EST$/u.exec(text);
  const localHour = (Number(hour) % 12) + (half === 'p' ? 12 : 0);
  const date = new Date(
    Date.UTC(+year, months.indexOf(month), +day, localHour + 5, +minute) +
      43200000
  );
  return `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()} ${date.getUTCHours()}:${minute} UTC`;
}
const names = months.map((month) => JSON.stringify(month)).join(', ');
export const dateManipulation = withText({
  pageid: 2051,
  revision: 419997,
  name: 'advance',
  inputs: inputs.map((text) => [text]),
  expected: inputs.map(later),
  javascript: `function advance(text) {
  const months = [${names}];
  let edge = 0;
  while (ut_scalar_at(text, edge) !== " ") edge++;
  const label = ut_scalar_slice(text, 0, edge);
  let month = 1;
  while (month < 12 && months[month - 1] !== label) month++;
  const digits = "0123456789";
  const values = [0,0,0];
  let pos = edge + 1;
  for (let part = 0; part < 3; part++) {
    while (ut_scalar_at(text, pos) !== " " && ut_scalar_at(text, pos) !== ":") {
      let digit = 0;
      while (digit < 10 && ut_scalar_at(digits, digit) !== ut_scalar_at(text, pos)) digit++;
      values[part] = values[part] * 10 + digit;
      pos++;
    }
    pos++;
  }
  let day = values[0];
  let year = values[1];
  let hour = values[2] % 12 + 17;
  const minute = ut_scalar_slice(text, pos, pos + 2);
  if (ut_scalar_at(text, pos + 2) === "p") hour += 12;
  if (hour >= 24) {
    hour -= 24;
    day++;
    const lengths = [31,28,31,30,31,30,31,31,30,31,30,31];
    if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) lengths[1] = 29;
    if (day > lengths[month - 1]) {
      day = 1;
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
  }
  return \`\${year}-\${month}-\${day} \${hour}:\${minute} UTC\`;
}`,
  python: `def advance(stamp):
    labels = [${names}]
    size = ut_scalar_length(stamp)
    boundary = 0
    while ut_scalar_at(stamp, boundary) != " ":
        boundary += 1
    name = ut_scalar_slice(stamp, 0, boundary)
    m = 12
    while m > 1 and labels[m-1] != name:
        m -= 1
    fields = [0, 0, 0]
    part = 0
    for i in range(boundary + 1, size - 9):
        c = ut_scalar_at(stamp, i)
        if c == " ":
            part += 1
        else:
            d = 9
            while d > 0 and ut_scalar_at("0123456789", d) != c:
                d -= 1
            fields[part] = fields[part] * 10 + d
    year = fields[1]
    h = fields[2] % 12 + 5
    if ut_scalar_at(stamp, size - 6) == "p":
        h += 12
    h += 12
    day = fields[0] + h // 24
    hour = h % 24
    count = 31
    if m == 4 or m == 6 or m == 9 or m == 11:
        count = 30
    if m == 2:
        count = 28
        if year % 400 == 0 or (year % 100 != 0 and year % 4 == 0):
            count = 29
    if day > count:
        day = 1
        year += m // 12
        m = m % 12 + 1
    minutes = ut_scalar_slice(stamp, size - 8, size - 6)
    return f"{year}-{m}-{day} {hour}:{minutes} UTC"`,
  go: `func advance(stamp string) string {
    names := []string{${names}}
    total := ut_scalar_length(stamp)
    cursor := 0
    for cursor < total && ut_scalar_at(stamp,cursor) != " " {
        cursor++
    }
    label := ut_scalar_slice(stamp,0,cursor)
    month := 1
    for j := 0; j < len(names); j++ {
        if names[j] == label {
            month = j + 1
        }
    }
    numbers := []int{0,0,0}
    k := 0
    for i := cursor + 1; i < total - 9; i++ {
        ch := ut_scalar_at(stamp,i)
        if ch == " " {
            k++
        } else {
            for digit := 0; digit < 10; digit++ {
                if ch == ut_scalar_at("0123456789", digit) {
                    numbers[k] = numbers[k] * 10 + digit
                }
            }
        }
    }
    hour := numbers[2] % 12 + 17
    if ut_scalar_at(stamp,total-6) == "p" {
        hour += 12
    }
    year := numbers[1]
    day := numbers[0]
    lengths := []int{0,31,28,31,30,31,30,31,31,30,31,30,31}
    if year%4 == 0 && (year%100 != 0 || year%400 == 0) {
        lengths[2]++
    }
    if hour > 23 {
        hour -= 24
        day++
        if day > lengths[month] {
            day = 1
            month++
        }
        if month == 13 {
            year++
            month = 1
        }
    }
    mins := ut_scalar_slice(stamp,total-8,total-6)
    return fmt.Sprintf("%v-%v-%v %v:%v UTC",year,month,day,hour,mins)
}`,
  rust: `fn advance(text: &str) -> String {
    let labels = vec![${months.map((m) => `String::from("${m}")`).join(', ')}];
    let mut m = 1;
    let mut pos = 0;
    while ut_scalar_at(text, pos) != " " {
        pos += 1;
    }
    let label = ut_scalar_slice(text, 0, pos);
    while m < 12 && labels[(m-1) as usize] != label {
        m += 1;
    }
    let mut parts = vec![0,0,0];
    for i in 0..3 {
        pos += 1;
        let mut c = ut_scalar_at(text, pos);
        while c != " " && c != ":" {
            let mut x = 0;
            while x < 10 && ut_scalar_at("0123456789", x) != c {
                x += 1;
            }
            parts[i as usize] = 10 * parts[i as usize] + x;
            pos += 1;
            c = ut_scalar_at(text, pos);
        }
    }
    let minute = ut_scalar_slice(text, pos + 1, pos + 3);
    let mut hours = parts[2] % 12 + 17;
    if ut_scalar_at(text,pos+3) == "p" {
        hours += 12;
    }
    let mut year = parts[1];
    let mut day = parts[0] + hours / 24;
    let hour = hours % 24;
    let lengths = vec![31,28,31,30,31,30,31,31,30,31,30,31];
    let mut last = lengths[(m - 1) as usize];
    if m == 2 && year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) {
        last += 1;
    }
    if day > last {
        day = 1;
        if m == 12 {
            year += 1;
        }
        m = m % 12 + 1;
    }
    return format!("{}-{}-{} {}:{} UTC", year, m, day, hour, minute);
}`,
});
