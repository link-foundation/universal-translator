// Every word for 10..19 contains e, as does "hundred". Neither
// "million" nor "thousand" contains e. Generate all eligible triples
// with an empty word for an absent group, excluding zero itself.
const units = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
];
const tens = [
  '',
  'ten',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];
const eligible = Array.from({ length: 100 }, (_, i) => i).filter(
  (i) => !(tens[Math.floor(i / 10)] + units[i % 10]).includes('e')
);
const values = eligible
  .filter((m) => m <= 10)
  .flatMap((m) =>
    eligible.flatMap((t) => eligible.map((u) => m * 1000000 + t * 1000 + u))
  );
const intervals = [
  [1, 1000, 1],
  [1000, 4000, 1],
  [1, 10000, 0],
  [1, 100000, 0],
  [1, 1000000, 0],
  [1, 10000000, 0],
  [1, 1, 1],
  [2000000, 2000007, 1],
];
const eban = {
  pageid: 12252,
  revision: 419049,
  name: 'eban',
  inputs: intervals,
  expected: intervals.map(([low, high, show]) => {
    const hits = values.filter((x) => x >= low && x <= high);
    return [...(show ? hits : []), 'count', hits.length].join(' ');
  }),
  javascript: `function eban(low, high, show) {
  const groups = new Array(20).fill(0);
  let length = 0;
  for (let t = 0; t <= 6; t++) {
    if (t === 0 || t >= 3) {
      for (let u = 0; u <= 6; u += 2) {
        groups[length] = t * 10 + u;
        length++;
      }
    }
  }
  let output = "";
  let count = 0;
  for (let m = 0; m <= 6; m += 2) {
    for (let i = 0; i < length; i++) {
      const prefix = m * 1000000 + groups[i] * 1000;
      if (prefix <= high) {
        for (let j = 0; j < length; j++) {
          const value = prefix + groups[j];
          if (value > 0 && value >= low && value <= high) {
            count++;
            if (show === 1) {
              output = \`\${output}\${value} \`;
            }
          }
        }
      }
    }
  }
  return \`\${output}count \${count}\`;
}`,
  python: `def eban(low, high, show):
    tens = [0, 30, 40, 50, 60]
    count = 0
    output = ""
    for millions in range(0, 7, 2):
        for a in range(5):
            for b in range(0, 7, 2):
                prefix = millions * 1000000 + (tens[a] + b) * 1000
                if prefix <= high and prefix + 66 >= low:
                    for c in range(5):
                        for d in range(0, 7, 2):
                            value = prefix + tens[c] + d
                            if value >= low and value <= high and value != 0:
                                count += 1
                                if show == 1:
                                    output = f"{output}{value} "
    return f"{output}count {count}"`,
  go: `func eban(low int, high int, show int) string {
    groups := make([]int, 20)
    n := 0
    for v := 0; v <= 66; v++ {
        digit := v % 10
        if digit <= 6 && digit % 2 == 0 && (v < 10 || v >= 30) {
            groups[n] = v
            n++
        }
    }
    out := ""
    count := 0
    for i := 0; i < n && groups[i] * 1000000 <= high; i++ {
        for j := 0; j < n; j++ {
            for k := 0; k < n; k++ {
                value := (groups[i] * 1000 + groups[j]) * 1000 + groups[k]
                if value > 0 && value >= low && value <= high {
                    if show == 1 {
                        out = fmt.Sprintf("%v%v ", out, value)
                    }
                    count++
                }
            }
        }
    }
    return fmt.Sprintf("%vcount %v", out, count)
}`,
  rust: `fn eban(low: i64, high: i64, show: i64) -> String {
    let tens = vec![0, 30, 40, 50, 60];
    let mut groups = vec![0; 20];
    for i in 0..20 {
        groups[i as usize] = tens[(i / 4) as usize] + (i % 4) * 2;
    }
    let mut count = 0;
    let mut result = String::new();
    for index in 1..1600 {
        let millions = index / 400;
        let thousands = (index / 20) % 20;
        let units = index % 20;
        let number = groups[millions as usize] * 1000000 + groups[thousands as usize] * 1000 + groups[units as usize];
        if number >= low && number <= high {
            count += 1;
            if show == 1 {
                result = format!("{}{} ", result, number);
            }
        }
    }
    return format!("{}count {}", result, count);
}`,
};
export const englishNumbers = [eban];
