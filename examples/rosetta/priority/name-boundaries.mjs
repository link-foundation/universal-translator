import { withText } from './strings.mjs';
// Spell out both names in full to check the programs' boundary-word logic.
// Required range below one million.
const words =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand'.split(
    ' '
  );
function nameOf(n) {
  if (n < 20) {
    return words[n];
  }
  const base = n >= 1000 ? 1000 : n >= 100 ? 100 : 10;
  const prefix =
    base === 10
      ? words[18 + Math.floor(n / 10)]
      : `${nameOf(Math.floor(n / base))} ${
          base === 100 ? 'hundred' : 'thousand'
        }`;
  return prefix + (n % base ? ` ${nameOf(n % base)}` : '');
}
function expected([rank, full]) {
  const values = [],
    counts = Array(10).fill(0);
  let name = nameOf(0);
  for (let n = 0; values.length < rank; n++) {
    if (n >= 999999) {
      throw Error('Insufficient terms');
    }
    const next = nameOf(n + 1);
    if (name.at(-1) === next[0]) {
      values.push(n);
      counts[n % 10]++;
    }
    name = next;
  }
  return (full ? values : [values.at(-1), ...counts]).join(' ');
}
const inputs = [
  [50, 1, words],
  [1000, 0, words],
  [10000, 0, words],
];
const matching = withText({
  pageid: 18844,
  revision: 417489,
  textLists: true,
  inputs,
  expected: inputs.map(expected),
  name: `matching`,
  javascript: `function matching(rank, full, words) {
  const paired = new Array(900).fill(0);
  for (let i = 0; i < 30; i++) {
    const size = ut_scalar_length(words[i]);
    for (let j = 0; j < 30; j++) {
      if (ut_scalar_compare(ut_scalar_at(words[i], size - 1), ut_scalar_at(words[j], 0)) === 0) {
        paired[i * 30 + j] = 1;
      }
    }
  }
  const counts = new Array(10).fill(0);
  let out = "";
  let n = 0;
  let count = 0;
  while (count < rank && n < 999999) {
    let tail = n % 100;
    if (tail === 0 && n > 0) {
      tail = 28;
      if (n % 1000 === 0) {
        tail = 29;
      }
    } else {
      if (tail >= 20) {
        if (tail % 10 === 0) {
          tail = 18 + Math.floor(tail / 10);
        } else {
          tail = tail % 10;
        }
      }
    }
    let head = n + 1;
    if (head >= 1000) {
      head = Math.floor(head / 1000);
    }
    if (head >= 100) {
      head = Math.floor(head / 100);
    }
    if (head >= 20) {
      head = 18 + Math.floor(head / 10);
    }
    if (paired[tail * 30 + head] === 1) {
      counts[n % 10] += 1;
      count += 1;
      if (full === 1 || count === rank) {
        if (out !== "") {
          out += " ";
        }
        out = \`\${out}\${n}\`;
      }
    }
    n += 1;
  }
  if (full === 0) {
    for (let k = 0; k < 10; k++) {
      const amount = counts[k];
      out += " ";
      out = \`\${out}\${amount}\`;
    }
  }
  return out;
}`,
  python: `def matching(rank, full, words):
    paired = [0] * (900)
    for i in range(0, 30):
        size = ut_scalar_length(words[i])
        for j in range(0, 30):
            if ut_scalar_compare(ut_scalar_at(words[i], size - 1), ut_scalar_at(words[j], 0)) == 0:
                paired[i * 30 + j] = 1
    counts = [0] * (10)
    out = ""
    n = 0
    count = 0
    while count < rank and n < 999999:
        tail = n % 100
        if tail == 0 and n > 0:
            tail = 28
            if n % 1000 == 0:
                tail = 29
        else:
            if tail >= 20:
                if tail % 10 == 0:
                    tail = 18 + tail // 10
                else:
                    tail = tail % 10
        head = n + 1
        if head >= 1000:
            head = head // 1000
        if head >= 100:
            head = head // 100
        if head >= 20:
            head = 18 + head // 10
        if paired[tail * 30 + head] == 1:
            counts[n % 10] += 1
            count += 1
            if full == 1 or count == rank:
                if out != "":
                    out += " "
                out = f"{out}{n}"
        n += 1
    if full == 0:
        for k in range(0, 10):
            amount = counts[k]
            out += " "
            out = f"{out}{amount}"
    return out`,
  go: `func matching(rank int, full int, words []string) string {
  paired := make([]int, 900)
  for i := 0; i < 30; i++ {
    size := ut_scalar_length(words[i])
    for j := 0; j < 30; j++ {
      if ut_scalar_compare(ut_scalar_at(words[i], size - 1), ut_scalar_at(words[j], 0)) == 0 {
        paired[i * 30 + j] = 1
      }
    }
  }
  counts := make([]int, 10)
  out := ""
  n := 0
  count := 0
  for count < rank && n < 999999 {
    tail := n % 100
    if tail == 0 && n > 0 {
      tail = 28
      if n % 1000 == 0 {
        tail = 29
      }
    } else {
      if tail >= 20 {
        if tail % 10 == 0 {
          tail = 18 + tail / 10
        } else {
          tail = tail % 10
        }
      }
    }
    head := n + 1
    if head >= 1000 {
      head = head / 1000
    }
    if head >= 100 {
      head = head / 100
    }
    if head >= 20 {
      head = 18 + head / 10
    }
    if paired[tail * 30 + head] == 1 {
      counts[n % 10] += 1
      count += 1
      if full == 1 || count == rank {
        if out != "" {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
      }
    }
    n += 1
  }
  if full == 0 {
    for k := 0; k < 10; k++ {
      amount := counts[k]
      out += " "
      out = fmt.Sprintf("%v%v", out, amount)
    }
  }
  return out
}`,
  rust: `fn matching(rank: i64, full: i64, words: Vec<String>) -> String {
  let mut paired = vec![0; (900) as usize];
  for i in 0..30 {
    let size = ut_scalar_length(&words[(i) as usize]);
    for j in 0..30 {
      if ut_scalar_compare(&ut_scalar_at(&words[(i) as usize], size - 1), &ut_scalar_at(&words[(j) as usize], 0)) == 0 {
        paired[(i * 30 + j) as usize] = 1;
      }
    }
  }
  let mut counts = vec![0; (10) as usize];
  let mut out = String::new();
  let mut n = 0;
  let mut count = 0;
  while count < rank && n < 999999 {
    let mut tail = n % 100;
    if tail == 0 && n > 0 {
      tail = 28;
      if n % 1000 == 0 {
        tail = 29;
      }
    } else {
      if tail >= 20 {
        if tail % 10 == 0 {
          tail = 18 + tail / 10;
        } else {
          tail = tail % 10;
        }
      }
    }
    let mut head = n + 1;
    if head >= 1000 {
      head = head / 1000;
    }
    if head >= 100 {
      head = head / 100;
    }
    if head >= 20 {
      head = 18 + head / 10;
    }
    if paired[(tail * 30 + head) as usize] == 1 {
      counts[(n % 10) as usize] += 1;
      count += 1;
      if full == 1 || count == rank {
        if out != "" {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
      }
    }
    n += 1;
  }
  if full == 0 {
    for k in 0..10 {
      let amount = counts[(k) as usize];
      out.push_str(" ");
      out = format!("{}{}", out, amount);
    }
  }
  return out;
}`,
});
export const nameBoundaries = [matching];
