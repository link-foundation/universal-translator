import { withText } from './strings.mjs';
// Page 3001 rules in order, omitting comments, including the unary
// multiplication rules by Donal Fellows. Additional cases exercise
// comments, blank lines, tabs, leftmost match, deletion and no rules.
const inputs = [
  [
    'A -> apple\nB -> bag\nS -> shop\nT -> the\nthe shop -> my brother\na never used -> .terminating rule',
    'I bought a B of As from T S.',
  ],
  [
    'A -> apple\nB -> bag\nS -> .shop\nT -> the\nthe shop -> my brother\na never used -> .terminating rule',
    'I bought a B of As from T S.',
  ],
  [
    'A -> apple\nWWWW -> with\nBgage -> ->.*\nB -> bag\n->.* -> money\nW -> WW\nS -> .shop\nT -> the\nthe shop -> my brother\na never used -> .terminating rule',
    'I bought a B of As W my Bgage from T S.',
  ],
  [
    '_+1 -> _1+\n1+1 -> 11+\n1! -> !1\n,! -> !+\n_! -> _\n1*1 -> x,@y\n1x -> xX\nX, -> 1,1\nX1 -> 1X\n_x -> _X\n,x -> ,X\ny1 -> 1y\ny_ -> _\n1@1 -> x,@y\n1@_ -> @_\n,@_ -> !_\n++ -> +\n_1 -> 1\n1+_ -> 1\n_+_ -> ',
    '_1111*11111_',
  ],
  [
    'A0 -> 1B\n0A1 -> C01\n1A1 -> C11\n0B0 -> A01\n1B0 -> A11\nB1 -> 1B\n0C0 -> B01\n1C0 -> B11\n0C1 -> H01\n1C1 -> H11',
    '000000A000000',
  ],
  ['# a -> b\n\n🍎\t ->  \t.ok\n', '🍎🍎'],
  ['x -> \n', 'aaxx'],
  ['', 'untouched'],
];
function expected([rules, source]) {
  const parsed = rules
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [, pattern, halt, replacement] = line.match(
        /^(.*?)[ \t]+->[ \t]+(\.?)(.*)$/u
      );
      return { pattern, halt, replacement };
    });
  let text = source;
  for (;;) {
    const rule = parsed.find(({ pattern }) => text.includes(pattern));
    if (!rule) {
      return text;
    }
    text = text.replace(rule.pattern, () => rule.replacement);
    if (rule.halt) {
      return text;
    }
  }
}
// The input domain is syntactically valid rulesets and terminating runs.
// Cache scalar offsets for rule fields, then scan in priority order.
const task = withText({
  pageid: 3001,
  revision: 415192,
  inputs,
  expected: inputs.map(expected),
  name: `rewrite`,
  javascript: `function rewrite(rules, source) {
  let out = ut_scalar_slice(source, 0, ut_scalar_length(source));
  const size = ut_scalar_length(rules);
  const blank = new Array(size).fill(0);
  const starts = new Array(size).fill(0);
  const ends = new Array(size).fill(0);
  const begins = new Array(size).fill(0);
  const stops = new Array(size).fill(0);
  const terminal = new Array(size).fill(0);
  let count = 0;
  let line = 0;
  let pos = 0;
  while (pos <= size) {
    let endline = 0;
    if (pos === size) {
      endline = 1;
    } else {
      const ch = ut_scalar_at(rules, pos);
      if (ut_scalar_compare(ch, " ") === 0 || ut_scalar_compare(ch, "\\t") === 0) {
        blank[pos] = 1;
      }
      if (ut_scalar_compare(ch, "\\n") === 0) {
        endline = 1;
      }
    }
    if (endline === 1) {
      if (pos > line && ut_scalar_compare(ut_scalar_at(rules, line), "#") !== 0) {
        let at = line + 1;
        while (at + 2 < pos) {
          if (blank[at - 1] === 1 && blank[at + 2] === 1 && ut_scalar_compare(ut_scalar_slice(rules, at, at + 2), "->") === 0) {
            let left = at - 1;
            while (left > line && blank[left - 1] === 1) {
              left -= 1;
            }
            let right = at + 3;
            while (right < pos && blank[right] === 1) {
              right += 1;
            }
            if (right < pos && ut_scalar_compare(ut_scalar_at(rules, right), ".") === 0) {
              terminal[count] = 1;
              right += 1;
            }
            starts[count] = line;
            ends[count] = left;
            begins[count] = right;
            stops[count] = pos;
            count += 1;
            at = pos;
          }
          at += 1;
        }
      }
      line = pos + 1;
    }
    pos += 1;
  }
  let index = 0;
  while (index < count) {
    const pattern = ut_scalar_slice(rules, starts[index], ends[index]);
    const width = ends[index] - starts[index];
    const length = ut_scalar_length(out);
    let offset = 0;
    while (offset + width <= length && ut_scalar_compare(pattern, ut_scalar_slice(out, offset, offset + width)) !== 0) {
      offset += 1;
    }
    if (offset + width > length) {
      index += 1;
    } else {
      const suffix = ut_scalar_slice(out, offset + width, length);
      out = ut_scalar_slice(out, 0, offset);
      out += ut_scalar_slice(rules, begins[index], stops[index]);
      out += suffix;
      if (terminal[index] === 1) {
        index = count;
      } else {
        index = 0;
      }
    }
  }
  return out;
}`,
  python: `def rewrite(rules, source):
    out = ut_scalar_slice(source, 0, ut_scalar_length(source))
    size = ut_scalar_length(rules)
    blank = [0] * (size)
    starts = [0] * (size)
    ends = [0] * (size)
    begins = [0] * (size)
    stops = [0] * (size)
    terminal = [0] * (size)
    count = 0
    line = 0
    pos = 0
    while pos <= size:
        endline = 0
        if pos == size:
            endline = 1
        else:
            ch = ut_scalar_at(rules, pos)
            if ut_scalar_compare(ch, " ") == 0 or ut_scalar_compare(ch, "\\t") == 0:
                blank[pos] = 1
            if ut_scalar_compare(ch, "\\n") == 0:
                endline = 1
        if endline == 1:
            if pos > line and ut_scalar_compare(ut_scalar_at(rules, line), "#") != 0:
                at = line + 1
                while at + 2 < pos:
                    if blank[at - 1] == 1 and blank[at + 2] == 1 and ut_scalar_compare(ut_scalar_slice(rules, at, at + 2), "->") == 0:
                        left = at - 1
                        while left > line and blank[left - 1] == 1:
                            left -= 1
                        right = at + 3
                        while right < pos and blank[right] == 1:
                            right += 1
                        if right < pos and ut_scalar_compare(ut_scalar_at(rules, right), ".") == 0:
                            terminal[count] = 1
                            right += 1
                        starts[count] = line
                        ends[count] = left
                        begins[count] = right
                        stops[count] = pos
                        count += 1
                        at = pos
                    at += 1
            line = pos + 1
        pos += 1
    index = 0
    while index < count:
        pattern = ut_scalar_slice(rules, starts[index], ends[index])
        width = ends[index] - starts[index]
        length = ut_scalar_length(out)
        offset = 0
        while offset + width <= length and ut_scalar_compare(pattern, ut_scalar_slice(out, offset, offset + width)) != 0:
            offset += 1
        if offset + width > length:
            index += 1
        else:
            suffix = ut_scalar_slice(out, offset + width, length)
            out = ut_scalar_slice(out, 0, offset)
            out += ut_scalar_slice(rules, begins[index], stops[index])
            out += suffix
            if terminal[index] == 1:
                index = count
            else:
                index = 0
    return out`,
  go: `func rewrite(rules string, source string) string {
  out := ut_scalar_slice(source, 0, ut_scalar_length(source))
  size := ut_scalar_length(rules)
  blank := make([]int, size)
  starts := make([]int, size)
  ends := make([]int, size)
  begins := make([]int, size)
  stops := make([]int, size)
  terminal := make([]int, size)
  count := 0
  line := 0
  pos := 0
  for pos <= size {
    endline := 0
    if pos == size {
      endline = 1
    } else {
      ch := ut_scalar_at(rules, pos)
      if ut_scalar_compare(ch, " ") == 0 || ut_scalar_compare(ch, "\\t") == 0 {
        blank[pos] = 1
      }
      if ut_scalar_compare(ch, "\\n") == 0 {
        endline = 1
      }
    }
    if endline == 1 {
      if pos > line && ut_scalar_compare(ut_scalar_at(rules, line), "#") != 0 {
        at := line + 1
        for at + 2 < pos {
          if blank[at - 1] == 1 && blank[at + 2] == 1 && ut_scalar_compare(ut_scalar_slice(rules, at, at + 2), "->") == 0 {
            left := at - 1
            for left > line && blank[left - 1] == 1 {
              left -= 1
            }
            right := at + 3
            for right < pos && blank[right] == 1 {
              right += 1
            }
            if right < pos && ut_scalar_compare(ut_scalar_at(rules, right), ".") == 0 {
              terminal[count] = 1
              right += 1
            }
            starts[count] = line
            ends[count] = left
            begins[count] = right
            stops[count] = pos
            count += 1
            at = pos
          }
          at += 1
        }
      }
      line = pos + 1
    }
    pos += 1
  }
  index := 0
  for index < count {
    pattern := ut_scalar_slice(rules, starts[index], ends[index])
    width := ends[index] - starts[index]
    length := ut_scalar_length(out)
    offset := 0
    for offset + width <= length && ut_scalar_compare(pattern, ut_scalar_slice(out, offset, offset + width)) != 0 {
      offset += 1
    }
    if offset + width > length {
      index += 1
    } else {
      suffix := ut_scalar_slice(out, offset + width, length)
      out = ut_scalar_slice(out, 0, offset)
      out += ut_scalar_slice(rules, begins[index], stops[index])
      out += suffix
      if terminal[index] == 1 {
        index = count
      } else {
        index = 0
      }
    }
  }
  return out
}`,
  rust: `fn rewrite(rules: &str, source: &str) -> String {
  let mut out = ut_scalar_slice(source, 0, ut_scalar_length(source));
  let size = ut_scalar_length(rules);
  let mut blank = vec![0; (size) as usize];
  let mut starts = vec![0; (size) as usize];
  let mut ends = vec![0; (size) as usize];
  let mut begins = vec![0; (size) as usize];
  let mut stops = vec![0; (size) as usize];
  let mut terminal = vec![0; (size) as usize];
  let mut count = 0;
  let mut line = 0;
  let mut pos = 0;
  while pos <= size {
    let mut endline = 0;
    if pos == size {
      endline = 1;
    } else {
      let ch = ut_scalar_at(rules, pos);
      if ut_scalar_compare(&ch, " ") == 0 || ut_scalar_compare(&ch, "\\t") == 0 {
        blank[(pos) as usize] = 1;
      }
      if ut_scalar_compare(&ch, "\\n") == 0 {
        endline = 1;
      }
    }
    if endline == 1 {
      if pos > line && ut_scalar_compare(&ut_scalar_at(rules, line), "#") != 0 {
        let mut at = line + 1;
        while at + 2 < pos {
          if blank[(at - 1) as usize] == 1 && blank[(at + 2) as usize] == 1 && ut_scalar_compare(&ut_scalar_slice(rules, at, at + 2), "->") == 0 {
            let mut left = at - 1;
            while left > line && blank[(left - 1) as usize] == 1 {
              left -= 1;
            }
            let mut right = at + 3;
            while right < pos && blank[(right) as usize] == 1 {
              right += 1;
            }
            if right < pos && ut_scalar_compare(&ut_scalar_at(rules, right), ".") == 0 {
              terminal[(count) as usize] = 1;
              right += 1;
            }
            starts[(count) as usize] = line;
            ends[(count) as usize] = left;
            begins[(count) as usize] = right;
            stops[(count) as usize] = pos;
            count += 1;
            at = pos;
          }
          at += 1;
        }
      }
      line = pos + 1;
    }
    pos += 1;
  }
  let mut index = 0;
  while index < count {
    let pattern = ut_scalar_slice(rules, starts[(index) as usize], ends[(index) as usize]);
    let width = ends[(index) as usize] - starts[(index) as usize];
    let length = ut_scalar_length(&out);
    let mut offset = 0;
    while offset + width <= length && ut_scalar_compare(&pattern, &ut_scalar_slice(&out, offset, offset + width)) != 0 {
      offset += 1;
    }
    if offset + width > length {
      index += 1;
    } else {
      let suffix = ut_scalar_slice(&out, offset + width, length);
      out = ut_scalar_slice(&out, 0, offset);
      out.push_str(&ut_scalar_slice(rules, begins[index], stops[index]));
      out.push_str(&suffix);
      if terminal[(index) as usize] == 1 {
        index = count;
      } else {
        index = 0;
      }
    }
  }
  return out;
}`,
});
export const markovRules = [task];
