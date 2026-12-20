import { withText } from './strings.mjs';

// Preserve decimal spellings beyond native integer precision and decide
// distinctness by the complete substring, including any leading zero.
const longer = [
  '9',
  '169',
  '12769',
  '1238769',
  '123498769',
  '12346098769',
  '1234572098769',
  '123456832098769',
  '12345679432098769',
  '1234567905432098769',
  '123456790165432098769',
  '83071934127905179083',
  '1320267947849490361205695',
  '10101',
  '11111',
];
const samples = [
  ...Array.from({ length: 26 }, (_, i) => [String(100 + i), 1]),
  ...longer.map((n) => [n, 2]),
];
const windows = withText({
  pageid: 13563,
  revision: 420657,
  name: 'palindromes',
  inputs: samples,
  expected: samples.map(([s, min]) => {
    const hits = new Set();
    for (let w = min; w <= s.length; w++) {
      for (let i = 0; i + w <= s.length; i++) {
        const token = s.slice(i, i + w);
        if (token === [...token].reverse().join('')) {
          hits.add(token);
        }
      }
    }
    return [...hits].join(' ') || 'none';
  }),
  javascript: `function palindromes(text, minimum) {
  const size = ut_scalar_length(text);
  let result = "";
  for (let width = minimum; width <= size; width++) {
    for (let pos = 0; pos <= size - width; pos++) {
      let left = pos;
      let right = pos + width - 1;
      while (left < right && ut_scalar_at(text, left) === ut_scalar_at(text, right)) {
        left++;
        right--;
      }
      if (left >= right) {
        const word = ut_scalar_slice(text, pos, pos + width);
        let previous = 0;
        while (previous < pos && ut_scalar_slice(text, previous, previous + width) !== word) {
          previous++;
        }
        if (previous === pos) {
          if (result !== "") {
            result += " ";
          }
          result += word;
        }
      }
    }
  }
  if (result === "") {
    return "none";
  }
  return result;
}`,
  python: `def palindromes(text, minimum):
    n = ut_scalar_length(text)
    result = ""
    for width in range(minimum, n + 1):
        for end in range(width, n + 1):
            start = end - width
            matches = True
            for k in range(width // 2):
                if ut_scalar_at(text, start + k) != ut_scalar_at(text, end - 1 - k):
                    matches = False
            if matches:
                token = ut_scalar_slice(text, start, end)
                for i in range(start):
                    if ut_scalar_slice(text, i, i + width) == token:
                        matches = False
                if matches:
                    if result != "":
                        result += " "
                    result += token
    if result == "":
        return "none"
    return result`,
  go: `func palindromes(text string, minimum int) string {
    n := ut_scalar_length(text)
    result := ""
    for w := minimum; w <= n; w++ {
        seen := make([]string, n)
        count := 0
        for start := 0; start + w <= n; start++ {
            token := ut_scalar_slice(text, start, start + w)
            i := 0
            for i < w / 2 && ut_scalar_at(token, i) == ut_scalar_at(token, w - i - 1) {
                i++
            }
            if i == w / 2 {
                j := 0
                for j < count && seen[j] != token {
                    j++
                }
                if j == count {
                    seen[count] = token
                    count++
                    if result != "" {
                        result += " "
                    }
                    result += token
                }
            }
        }
    }
    if result == "" {
        return "none"
    }
    return result
}`,
  rust: `fn palindromes(text: &str, minimum: i64) -> String {
    let n = ut_scalar_length(text);
    let mut out = String::new();
    for width in minimum..n + 1 {
        let mut start = 0;
        while start + width <= n {
            let word = ut_scalar_slice(text, start, start + width);
            let mut good = true;
            for k in 0..width / 2 {
                if ut_scalar_at(&word, k) != ut_scalar_at(&word, width - k - 1) {
                    good = false;
                }
            }
            if good {
                let mut i = start;
                while i > 0 && good {
                    i -= 1;
                    if ut_scalar_slice(text, i, i + width) == word {
                        good = false;
                    }
                }
            }
            if good {
                if out != "" {
                    out.push_str(" ");
                }
                out.push_str(&word);
            }
            start += 1;
        }
    }
    if out == "" {
        return String::from("none");
    }
    return out;
}`,
});

// Civil dates in the proleptic Gregorian calendar. Use ISO dates and
// compare epoch-day differences with independent ECMAScript date parsing.
const days = [
  ['20240228', '20240301'],
  ['19000228', '19000301'],
  ['20000228', '20000301'],
  ['19991231', '20000101'],
  ['00010101', '99991231'],
  ['20211107', '20211107'],
  ['20260303', '20021025'],
].map((row) =>
  row.map((s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`)
);
const dates = withText({
  pageid: 12579,
  revision: 420587,
  name: 'days_between',
  inputs: days,
  expected: days.map(
    ([a, b]) => Math.abs(Date.parse(b) - Date.parse(a)) / 86400000
  ),
  javascript: `function serial(date) {
  let year = 0;
  let month = 0;
  let day = 0;
  for (let i = 0; i < 10; i++) {
    if (i !== 4 && i !== 7) {
      let d = 0;
      while (ut_scalar_at("0123456789", d) !== ut_scalar_at(date, i)) {
        d++;
      }
      if (i < 4) {
        year = year * 10 + d;
      } else if (i < 7) {
        month = month * 10 + d;
      } else {
        day = day * 10 + d;
      }
    }
  }
  if (month <= 2) {
    year--;
    month += 12;
  }
  return 365 * year + Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400) + Math.floor((153 * (month - 3) + 2) / 5) + day;
}

function days_between(a, b) {
  const delta = serial(a) - serial(b);
  if (delta < 0) {
    return -delta;
  }
  return delta;
}`,
  python: `def serial(date):
    fields = [0, 0, 0]
    part = 0
    for i in range(10):
        c = ut_scalar_at(date, i)
        if c == "-":
            part += 1
        else:
            for digit in range(10):
                if c == ut_scalar_at("0123456789", digit):
                    fields[part] = fields[part] * 10 + digit
    y = fields[0]
    m = fields[1]
    past = y - 1
    offsets = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    days = past * 365 + past // 4 - past // 100 + past // 400
    if m > 2 and y % 4 == 0 and (y % 100 != 0 or y % 400 == 0):
        days += 1
    return days + offsets[m - 1] + fields[2]

def days_between(a, b):
    x = serial(a)
    y = serial(b)
    if x < y:
        return y - x
    return x - y`,
  go: `func field(text string, begin int, end int) int {
    value := 0
    for i := begin; i < end; i++ {
        d := 0
        for ut_scalar_at("0123456789", d) != ut_scalar_at(text, i) {
            d++
        }
        value = value * 10 + d
    }
    return value
}

func serial(text string) int {
    year := field(text, 0, 4)
    month := field(text, 5, 7)
    total := field(text, 8, 10)
    lengths := []int{31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31}
    if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) {
        lengths[1] = 29
    }
    for k := 1; k < month; k++ {
        total += lengths[k - 1]
    }
    past := year - 1
    return total + past * 365 + past / 4 - past / 100 + past / 400
}

func days_between(first string, last string) int {
    diff := serial(last) - serial(first)
    if diff < 0 {
        return -diff
    }
    return diff
}`,
  rust: `fn serial(date: &str) -> i64 {
    let mut stamp = 0;
    for i in 0..10 {
        let c = ut_scalar_at(date, i);
        if c != "-" {
            let mut k = 0;
            while c != ut_scalar_at("0123456789", k) {
                k += 1;
            }
            stamp = stamp * 10 + k;
        }
    }
    let month = (stamp / 100) % 100;
    let mut year = stamp / 10000;
    let m = (month + 9) % 12;
    if month < 3 {
        year -= 1;
    }
    let era = year / 400;
    let y = year % 400;
    return era * 146097 + y * 365 + y / 4 - y / 100 + (153 * m + 2) / 5 + stamp % 100;
}

fn days_between(a: &str, b: &str) -> i64 {
    let d = serial(a) - serial(b);
    if d < 0 {
        return -d;
    }
    return d;
}`,
});

// Encode the month and day as 100 * month + day. After the first
// statement no possible day in Albert's month can be unique.
const candidates = [515, 516, 519, 617, 618, 714, 716, 814, 815, 817];
const calendars = [
  candidates,
  [...candidates].reverse(),
  candidates.map((x) => x + 100),
  [101, 102, 201, 202],
  [101, 202],
];
function solve(choices) {
  const count = (arr, id) => arr.filter((x) => x === id).length;
  const month = (d) => Math.floor(d / 100);
  const day = (d) => d % 100;
  const unsafe = choices
    .filter((x) => count(choices.map(day), day(x)) === 1)
    .map(month);
  const a = choices.filter(
    (x) => count(choices.map(month), month(x)) > 1 && !unsafe.includes(month(x))
  );
  const b = a.filter((x) => count(a.map(day), day(x)) === 1);
  const result = b.filter((x) => count(b.map(month), month(x)) === 1);
  return result.length === 1 ? result[0] : 0;
}
const birthday = {
  pageid: 12118,
  revision: 419302,
  name: 'birthday',
  inputs: calendars.map((c) => [c]),
  expected: calendars.map(solve),
  javascript: `function birthday(choices) {
  const n = choices.length;
  const months = new Array(13).fill(0);
  const days = new Array(32).fill(0);
  for (let i = 0; i < n; i++) {
    months[Math.floor(choices[i] / 100)] += 1;
    days[choices[i] % 100] += 1;
  }
  for (let j = 0; j < n; j++) {
    if (days[choices[j] % 100] === 1) {
      months[Math.floor(choices[j] / 100)] = 0;
    }
  }
  const possible = new Array(32).fill(0);
  for (let k = 0; k < n; k++) {
    if (months[Math.floor(choices[k] / 100)] > 1) {
      possible[choices[k] % 100] += 1;
    }
  }
  const last = new Array(13).fill(0);
  for (let p = 0; p < n; p++) {
    if (months[Math.floor(choices[p] / 100)] > 1 && possible[choices[p] % 100] === 1) {
      last[Math.floor(choices[p] / 100)] += 1;
    }
  }
  let answer = 0;
  for (let q = 0; q < n; q++) {
    if (last[Math.floor(choices[q] / 100)] === 1 && possible[choices[q] % 100] === 1) {
      if (answer !== 0) {
        return 0;
      }
      answer = choices[q];
    }
  }
  return answer;
}`,
  python: `def birthday(dates):
    n = len(dates)
    active = [1] * n
    for i in range(n):
        month_count = 0
        for j in range(n):
            if dates[i] // 100 == dates[j] // 100:
                month_count += 1
                matches = 0
                for k in range(n):
                    if dates[k] % 100 == dates[j] % 100:
                        matches += 1
                if matches == 1:
                    active[i] = 0
        if month_count < 2:
            active[i] = 0
    known = [0] * n
    for p in range(n):
        matches = 0
        for q in range(n):
            if dates[p] % 100 == dates[q] % 100:
                matches += active[q]
        if matches == 1:
            known[p] = active[p]
    answer = 0
    for r in range(n):
        remaining = 0
        for t in range(n):
            if dates[r] // 100 == dates[t] // 100:
                remaining += known[t]
        if known[r] == 1 and remaining == 1:
            if answer != 0:
                return 0
            answer = dates[r]
    return answer`,
  go: `func birthday(dates []int) int {
    n := len(dates)
    days := make([]int, 32)
    months := make([]int, 13)
    for i := 0; i < n; i++ {
        days[dates[i] % 100] += 1
        months[dates[i] / 100] += 1
    }
    for j := 0; j < n; j++ {
        if days[dates[j] % 100] == 1 {
            months[dates[j] / 100] = 0
        }
    }
    byDay := make([]int, 32)
    for k := 0; k < n; k++ {
        day := dates[k] % 100
        if months[dates[k] / 100] > 1 {
            if byDay[day] == 0 {
                byDay[day] = dates[k]
            } else {
                byDay[day] = -1
            }
        }
    }
    byMonth := make([]int, 13)
    for d := 1; d <= 31; d++ {
        if byDay[d] > 0 {
            m := byDay[d] / 100
            if byMonth[m] == 0 {
                byMonth[m] = byDay[d]
            } else {
                byMonth[m] = -1
            }
        }
    }
    answer := 0
    for h := 1; h <= 12; h++ {
        if byMonth[h] > 0 {
            if answer > 0 {
                return 0
            }
            answer = byMonth[h]
        }
    }
    return answer
}`,
  rust: `fn birthday(dates: Vec<i64>) -> i64 {
    let n = dates.len() as i64;
    let mut totals = vec![0; 32];
    let mut allowed = vec![0; 13];
    for i in 0..n {
        let v = dates[i as usize];
        totals[(v % 100) as usize] += 1;
        allowed[(v / 100) as usize] += 1;
    }
    for j in 0..n {
        let v = dates[j as usize];
        if totals[(v % 100) as usize] == 1 {
            allowed[(v / 100) as usize] = 0;
        }
    }
    let mut options = vec![0; 32];
    for k in 0..n {
        let v = dates[k as usize];
        if allowed[(v / 100) as usize] > 1 {
            options[(v % 100) as usize] += 1;
        }
    }
    let mut answer = 0;
    for m in 1..13 {
        if allowed[m as usize] > 1 {
            let mut size = 0;
            let mut candidate = 0;
            for t in 0..n {
                let v = dates[t as usize];
                if v / 100 == m && options[(v % 100) as usize] == 1 {
                    size += 1;
                    candidate = v;
                }
            }
            if size == 1 {
                if answer != 0 {
                    return 0;
                }
                answer = candidate;
            }
        }
    }
    return answer;
}`,
};
export const decimalWindows = [windows, dates, birthday];
