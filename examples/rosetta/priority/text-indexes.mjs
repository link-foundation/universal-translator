import { withText } from './strings.mjs';

// The supported names contain ASCII letters. H and W are transparent,
// while a vowel (including Y) resets the previous consonant's group.
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lower = upper.toLowerCase();
const groups = '0123012-02245501262301-202';
const soundex = withText({
  pageid: 2758,
  revision: 416048,
  name: 'soundex',
  inputs: [
    'Ashcraft',
    'Tymczak',
    'ASHCROFT',
    'Robert',
    'rupert',
    'Rubin',
    'Pfister',
    'Jackson',
    'Bwb',
    'Bab',
    'Lee',
    'Lloyd',
    'B',
    'Byb',
  ].map((s) => [s]),
  expected: [
    'A-261',
    'T-522',
    'A-261',
    'R-163',
    'R-163',
    'R-150',
    'P-236',
    'J-250',
    'B-000',
    'B-100',
    'L-000',
    'L-300',
    'B-000',
    'B-100',
  ],
  javascript: `function soundex(name) {
  let prev = "";
  let result = "";
  for (let i = 0; i < ut_scalar_length(name); i++) {
    const letter = ut_scalar_at(name, i);
    let pos = 0;
    while (ut_scalar_at("${upper}", pos) !== letter && ut_scalar_at("${lower}", pos) !== letter) {
      pos++;
    }
    const group = ut_scalar_at("${groups}", pos);
    if (i === 0) {
      result = ut_scalar_at("${upper}", pos) + "-";
    } else if (group !== prev && group !== "0" && group !== "-") {
      result += group;
    }
    if (group !== "-") {
      prev = group;
    }
  }
  return ut_scalar_slice(result + "000", 0, 5);
}`,
  python: `def soundex(name):
    prev = ""
    result = ""
    for i in range(ut_scalar_length(name)):
        letter = ut_scalar_at(name, i)
        pos = 0
        while ut_scalar_at("${upper}", pos) != letter and ut_scalar_at("${lower}", pos) != letter:
            pos += 1
        group = ut_scalar_at("${groups}", pos)
        if i == 0:
            result = ut_scalar_at("${upper}", pos) + "-"
        elif group != prev and group != "0" and group != "-":
            result += group
        if group != "-":
            prev = group
    return ut_scalar_slice(result + "000", 0, 5)`,
  go: `func soundex(name string) string {
  prev := ""
  result := ""
  for i := 0; i < ut_scalar_length(name); i++ {
    letter := ut_scalar_at(name, i)
    pos := 0
    for ut_scalar_at("${upper}", pos) != letter && ut_scalar_at("${lower}", pos) != letter {
      pos++
    }
    group := ut_scalar_at("${groups}", pos)
    if i == 0 {
      result = ut_scalar_at("${upper}", pos) + "-"
    } else if group != prev && group != "0" && group != "-" {
      result += group
    }
    if group != "-" {
      prev = group
    }
  }
  return ut_scalar_slice(result + "000", 0, 5)
}`,
  rust: `fn soundex(name: &str) -> String {
  let mut prev = String::new();
  let mut result = String::new();
  for i in 0..ut_scalar_length(name) {
    let letter = ut_scalar_at(name, i);
    let mut pos = 0;
    while ut_scalar_at("${upper}", pos) != letter && ut_scalar_at("${lower}", pos) != letter {
      pos += 1;
    }
    let group = ut_scalar_at("${groups}", pos);
    if i == 0 {
      result = format!("{}-", ut_scalar_at("${upper}", pos));
    } else if group != prev && group != "0" && group != "-" {
      result.push_str(&group);
    }
    if group != "-" {
      prev = group;
    }
  }
  result.push_str("000");
  return ut_scalar_slice(&result, 0, 5);
}`,
});

// The oracle compares ordered subsequences with floating-point arithmetic.
// Programs instead keep an exact fraction until rounding to millionths.
function similarity(left, right, distance) {
  if (left === right && left.length > 0) {
    return distance ? 0 : 1;
  }
  const a = [...left],
    b = [...right],
    radius = Math.floor(Math.max(a.length, b.length) / 2) - 1;
  const used = new Set();
  const matches = a.filter((c, i) => {
    const j = b.findIndex(
      (other, k) => other === c && !used.has(k) && Math.abs(i - k) <= radius
    );
    if (j < 0) {
      return false;
    }
    used.add(j);
    return true;
  });
  const m = matches.length;
  if (!m) {
    return distance ? 1 : 0;
  }
  const ordered = b.filter((_, k) => used.has(k));
  const t = matches.filter((c, i) => c !== ordered[i]).length / 2;
  const score = (m / a.length + m / b.length + (m - t) / m) / 3;
  const prefix = a.slice(0, 4).findIndex((c, i) => b[i] !== c);
  return distance
    ? (1 - score) * (1 - (prefix < 0 ? Math.min(4, a.length) : prefix) / 10)
    : score;
}
const metrics = {
  javascript: `function metric(a, b, distance) {
  const x = ut_scalar_length(a);
  const y = ut_scalar_length(b);
  let size = x;
  if (y > x) {
    size = y;
  }
  let radius = Math.floor(size / 2) - 1;
  if (radius < 0) {
    radius = 0;
  }
  const used = new Array(y).fill(0);
  let shared = "";
  for (let i = 0; i < x; i++) {
    let j = i - radius;
    if (j < 0) {
      j = 0;
    }
    while (j < y && j <= i + radius && (used[j] === 1 || ut_scalar_at(a, i) !== ut_scalar_at(b, j))) {
      j++;
    }
    if (j < y && j <= i + radius) {
      used[j] = 1;
      shared += ut_scalar_at(a, i);
    }
  }
  const m = ut_scalar_length(shared);
  if (m === 0) {
    return distance * 1000000;
  }
  let p = 0;
  let differences = 0;
  for (let k = 0; k < y; k++) {
    if (used[k] === 1) {
      if (ut_scalar_at(shared, p) !== ut_scalar_at(b, k)) {
        differences++;
      }
      p++;
    }
  }
  let num = 2 * m * m * (x + y) + (2 * m - differences) * x * y;
  let den = 6 * m * x * y;
  if (distance === 1) {
    let prefix = 0;
    while (prefix < 4 && prefix < x && prefix < y && ut_scalar_at(a, prefix) === ut_scalar_at(b, prefix)) {
      prefix++;
    }
    num = (den - num) * (10 - prefix);
    den *= 10;
  }
  return Math.floor((2000000 * num + den) / (2 * den));
}

function decimal(score) {
  if (score === 1000000) {
    return "1.000000";
  }
  let value = score;
  let digits = "";
  for (let i = 0; i < 6; i++) {
    digits = ut_scalar_at("0123456789", value % 10) + digits;
    value = Math.floor(value / 10);
  }
  return "0." + digits;
}`,
  python: `def metric(a, b, distance):
    x = ut_scalar_length(a)
    y = ut_scalar_length(b)
    size = x
    if y > x:
        size = y
    radius = size // 2 - 1
    if radius < 0:
        radius = 0
    used = [0] * y
    shared = ""
    for i in range(x):
        j = i - radius
        if j < 0:
            j = 0
        while j < y and j <= i + radius and (used[j] == 1 or ut_scalar_at(a, i) != ut_scalar_at(b, j)):
            j += 1
        if j < y and j <= i + radius:
            used[j] = 1
            shared += ut_scalar_at(a, i)
    m = ut_scalar_length(shared)
    if m == 0:
        return distance * 1000000
    p = 0
    differences = 0
    for k in range(y):
        if used[k] == 1:
            if ut_scalar_at(shared, p) != ut_scalar_at(b, k):
                differences += 1
            p += 1
    num = 2 * m * m * (x + y) + (2 * m - differences) * x * y
    den = 6 * m * x * y
    if distance == 1:
        prefix = 0
        while prefix < 4 and prefix < x and prefix < y and ut_scalar_at(a, prefix) == ut_scalar_at(b, prefix):
            prefix += 1
        num = (den - num) * (10 - prefix)
        den *= 10
    return (2000000 * num + den) // (2 * den)

def decimal(score):
    if score == 1000000:
        return "1.000000"
    value = score
    digits = ""
    for i in range(6):
        digits = ut_scalar_at("0123456789", value % 10) + digits
        value = value // 10
    return "0." + digits`,
  go: `func metric(a string, b string, distance int) int {
  x := ut_scalar_length(a)
  y := ut_scalar_length(b)
  size := x
  if y > x {
    size = y
  }
  radius := size / 2 - 1
  if radius < 0 {
    radius = 0
  }
  used := make([]int, y)
  shared := ""
  for i := 0; i < x; i++ {
    j := i - radius
    if j < 0 {
      j = 0
    }
    for j < y && j <= i + radius && (used[j] == 1 || ut_scalar_at(a, i) != ut_scalar_at(b, j)) {
      j++
    }
    if j < y && j <= i + radius {
      used[j] = 1
      shared += ut_scalar_at(a, i)
    }
  }
  m := ut_scalar_length(shared)
  if m == 0 {
    return distance * 1000000
  }
  p := 0
  differences := 0
  for k := 0; k < y; k++ {
    if used[k] == 1 {
      if ut_scalar_at(shared, p) != ut_scalar_at(b, k) {
        differences++
      }
      p++
    }
  }
  num := 2 * m * m * (x + y) + (2 * m - differences) * x * y
  den := 6 * m * x * y
  if distance == 1 {
    prefix := 0
    for prefix < 4 && prefix < x && prefix < y && ut_scalar_at(a, prefix) == ut_scalar_at(b, prefix) {
      prefix++
    }
    num = (den - num) * (10 - prefix)
    den *= 10
  }
  return (2000000 * num + den) / (2 * den)
}

func decimal(score int) string {
  if score == 1000000 {
    return "1.000000"
  }
  value := score
  digits := ""
  for i := 0; i < 6; i++ {
    digits = ut_scalar_at("0123456789", value % 10) + digits
    value = value / 10
  }
  return "0." + digits
}`,
  rust: `fn metric(a: &str, b: &str, distance: i64) -> i64 {
  let x = ut_scalar_length(a);
  let y = ut_scalar_length(b);
  let mut size = x;
  if y > x {
    size = y;
  }
  let mut radius = size / 2 - 1;
  if radius < 0 {
    radius = 0;
  }
  let mut used = vec![0; y as usize];
  let mut shared = String::new();
  for i in 0..x {
    let mut j = i - radius;
    if j < 0 {
      j = 0;
    }
    while j < y && j <= i + radius && (used[j as usize] == 1 || ut_scalar_at(a, i) != ut_scalar_at(b, j)) {
      j += 1;
    }
    if j < y && j <= i + radius {
      used[j as usize] = 1;
      shared.push_str(&ut_scalar_at(a, i));
    }
  }
  let m = ut_scalar_length(&shared);
  if m == 0 {
    return distance * 1000000;
  }
  let mut p = 0;
  let mut differences = 0;
  for k in 0..y {
    if used[k as usize] == 1 {
      if ut_scalar_at(&shared, p) != ut_scalar_at(b, k) {
        differences += 1;
      }
      p += 1;
    }
  }
  let mut num = 2 * m * m * (x + y) + (2 * m - differences) * x * y;
  let mut den = 6 * m * x * y;
  if distance == 1 {
    let mut prefix = 0;
    while prefix < 4 && prefix < x && prefix < y && ut_scalar_at(a, prefix) == ut_scalar_at(b, prefix) {
      prefix += 1;
    }
    num = (den - num) * (10 - prefix);
    den *= 10;
  }
  return (2000000 * num + den) / (2 * den);
}

fn decimal(score: i64) -> String {
  if score == 1000000 {
    return String::from("1.000000");
  }
  let mut value = score;
  let mut digits = String::new();
  for _i in 0..6 {
    digits = format!("{}{}", ut_scalar_at("0123456789", value % 10), digits);
    value = value / 10;
  }
  return format!("0.{}", digits);
}`,
};
const pairs = [
  ['MARTHA', 'MARHTA'],
  ['DIXON', 'DICKSONX'],
  ['JELLYFISH', 'SMELLYFISH'],
  ['DWAYNE', 'DUANE'],
  ['a', 'a'],
  ['', 'b'],
  ['cat', 'dog'],
  ['🍁猫🍁', '🍁猫猫'],
  ['ababab', 'bababa'],
];
const jaro = withText({
  pageid: 10921,
  revision: 417397,
  name: 'jaro',
  inputs: pairs,
  expected: pairs.map(([a, b]) => similarity(a, b, false).toFixed(6)),
  javascript: `${metrics.javascript}\n\nfunction jaro(a, b) {
  return decimal(metric(a, b, 0));
}`,
  python: `${metrics.python}\n\ndef jaro(a, b):
    return decimal(metric(a, b, 0))`,
  go: `${metrics.go}\n\nfunc jaro(a string, b string) string {
  return decimal(metric(a, b, 0))
}`,
  rust: `${metrics.rust}\n\nfn jaro(a: &str, b: &str) -> String {
  return decimal(metric(a, b, 0));
}`,
});

// Use one compact dictionary for all queries. Ignore the invisible
// zero-width spaces trailing three quoted words in the wiki markup.
const queries =
  'accomodate definately goverment occured publically recieve seperate untill wich'.split(
    ' '
  );
const dictionary =
  'receive accommodated until publicly definite government which occurrence public accommodate separate wit separately reception definitely governed still occurred witch recipient account politics separation occurrences receivers direction'.split(
    ' '
  );
const winkler = withText({
  pageid: 12993,
  revision: 414277,
  name: 'suggest',
  textLists: true,
  inputs: queries.map((word) => [word, dictionary]),
  expected: queries.map((word) => {
    const found = dictionary
      .map((candidate) => [candidate, similarity(word, candidate, true)])
      .sort((a, b) => a[1] - b[1])
      .slice(0, 2);
    return [word, ...found.flatMap(([match, d]) => [match, d.toFixed(6)])].join(
      ' '
    );
  }),
  javascript: `${metrics.javascript}\n\nfunction suggest(word, words) {
  let first = "";
  let second = "";
  let low = 1000001;
  let high = 1000001;
  for (let i = 0; i < words.length; i++) {
    const score = metric(word, words[i], 1);
    if (score < low) {
      second = first;
      high = low;
      first = words[i];
      low = score;
    } else if (score < high) {
      second = words[i];
      high = score;
    }
  }
  return word + " " + first + " " + decimal(low) + " " + second + " " + decimal(high);
}`,
  python: `${metrics.python}\n\ndef suggest(word, words):
    first = ""
    second = ""
    low = 1000001
    high = 1000001
    for i in range(len(words)):
        score = metric(word, words[i], 1)
        if score < low:
            second = first
            high = low
            first = words[i]
            low = score
        elif score < high:
            second = words[i]
            high = score
    return word + " " + first + " " + decimal(low) + " " + second + " " + decimal(high)`,
  go: `${metrics.go}\n\nfunc suggest(word string, words []string) string {
  first := ""
  second := ""
  low := 1000001
  high := 1000001
  for i := 0; i < len(words); i++ {
    score := metric(word, words[i], 1)
    if score < low {
      second = first
      high = low
      first = words[i]
      low = score
    } else if score < high {
      second = words[i]
      high = score
    }
  }
  return word + " " + first + " " + decimal(low) + " " + second + " " + decimal(high)
}`,
  rust: `${
    metrics.rust
  }\n\nfn suggest(word: &str, words: Vec<String>) -> String {
  let mut first = String::new();
  let mut second = String::new();
  let mut low = 1000001;
  let mut high = 1000001;
  for i in 0..words.len() as i64 {
    let score = metric(word, &words[i as usize], 1);
    if score < low {
      second = first.clone();
      high = low;
      first = words[i as usize].clone();
      low = score;
    } else if score < high {
      second = words[i as usize].clone();
      high = score;
    }
  }
  return format!("{} {} {} {} {}", word, first, decimal(low), second, decimal(high));
}`,
});
export const textIndexes = [soundex, jaro, winkler];
