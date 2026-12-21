// The rank windows need at most 96 removals. For the decimal range
// queries at most nine digits are enqueued, or 9*(2^9-1) entries.
// Check breadth-first extension against sorted depth-first traversals.
const labels = [...'0123456789ABCDEF'];
const cases = Array.from({ length: 15 }, (_, i) => [
  i + 2,
  4 * (i + 2),
  6 * (i + 2),
  1,
  labels,
]);
cases.push([10, 1000, 9999, 0, labels], [10, 100000000, 130000000, 0, labels]);
function reference([base, first, last, ranked]) {
  const values = [];
  function append(value, place) {
    if (ranked ? place > (base === 2 ? 12 : 8) : value > last) {
      return;
    }
    values.push(value);
    const previous = value % base;
    if (previous > 0) {
      append(value * base + previous - 1, place + 1);
    }
    if (previous + 1 < base) {
      append(value * base + previous + 1, place + 1);
    }
  }
  for (let d = 1; d < base; d++) {
    append(d, 1);
  }
  values.sort((a, b) => a - b);
  if (ranked && values.length < last) {
    throw new Error('Insufficient terms');
  }
  const selected = ranked
    ? values.slice(first - 1, last)
    : values.filter((x) => x >= first);
  return selected.map((x) => x.toString(base).toUpperCase()).join(' ');
}
const esthetic = {
  pageid: 12798,
  revision: 417924,
  name: 'esthetic',
  textLists: [4],
  inputs: cases,
  expected: cases.map(reference),
  javascript: `function esthetic(base, first, last, ranked, labels) {
  const queue = new Array(8192).fill(0);
  let head = 0;
  let tail = base - 1;
  for (let i = 0; i < tail; i++) queue[i] = i + 1;
  let out = "";
  while (head < tail && (ranked === 0 || head < last)) {
    const value = queue[head];
    head++;
    let key = value;
    if (ranked === 1) key = head;
    if (key >= first && key <= last) {
      let text = "";
      let x = value;
      while (x > 0) {
        const symbol = labels[x % base];
        text = \`\${symbol}\${text}\`;
        x = Math.floor(x / base);
      }
      if (out !== "") out += " ";
      out += text;
    }
    const digit = value % base;
    for (let j = 0; j < 2; j++) {
      const next = digit - 1 + 2 * j;
      const child = value * base + next;
      if (next >= 0 && next < base && (ranked === 1 || child <= last)) {
        queue[tail] = child;
        tail++;
      }
    }
  }
  return out;
}`,
  python: `def esthetic(base, first, last, ranked, labels):
    queue = [0] * 8192
    head = 0
    tail = base - 1
    for i in range(tail):
        queue[i] = i + 1
    out = ""
    while head < tail and (ranked == 0 or head < last):
        value = queue[head]
        head += 1
        key = value
        if ranked == 1:
            key = head
        if key >= first and key <= last:
            text = ""
            x = value
            while x > 0:
                symbol = labels[x % base]
                text = f"{symbol}{text}"
                x = x // base
            if out != "":
                out += " "
            out += text
        digit = value % base
        for j in range(2):
            following = digit - 1 + 2 * j
            child = value * base + following
            if following >= 0 and following < base and (ranked == 1 or child <= last):
                queue[tail] = child
                tail += 1
    return out`,

  go: `func esthetic(base int, first int, last int, ranked int, labels []string) string {
  queue := make([]int, 8192)
  head := 0
  tail := base - 1
  for i := 0; i < tail; i++ {
    queue[i] = i + 1
  }
  out := ""
  for head < tail && (ranked == 0 || head < last) {
    value := queue[head]
    head++
    key := value
    if ranked == 1 {
      key = head
    }
    if key >= first && key <= last {
      text := ""
      x := value
      for x > 0 {
        symbol := labels[x % base]
        text = fmt.Sprintf("%v%v", symbol, text)
        x = x / base
      }
      if out != "" {
        out += " "
      }
      out += text
    }
    digit := value % base
    for j := 0; j < 2; j++ {
      next := digit - 1 + 2 * j
      child := value * base + next
      if next >= 0 && next < base && (ranked == 1 || child <= last) {
        queue[tail] = child
        tail++
      }
    }
  }
  return out
}`,
  rust: `fn esthetic(base: i64, first: i64, last: i64, ranked: i64, labels: Vec<String>) -> String {
  let mut queue = vec![0; 8192];
  let mut head = 0;
  let mut tail = base - 1;
  for i in 0..tail {
    queue[i as usize] = i + 1;
  }
  let mut out = String::new();
  while head < tail && (ranked == 0 || head < last) {
    let value = queue[head as usize];
    head += 1;
    let mut key = value;
    if ranked == 1 {
      key = head;
    }
    if key >= first && key <= last {
      let mut text = String::new();
      let mut x = value;
      while x > 0 {
        let symbol = &labels[(x % base) as usize];
        text = format!("{}{}", symbol, text);
        x = x / base;
      }
      if out != "" {
        out.push_str(" ");
      }
      out.push_str(&text);
    }
    let digit = value % base;
    for j in 0..2 {
      let next = digit - 1 + 2 * j;
      let child = value * base + next;
      if next >= 0 && next < base && (ranked == 1 || child <= last) {
        queue[tail as usize] = child;
        tail += 1;
      }
    }
  }
  return out;
}`,
};
export const estheticRanges = [esthetic];
