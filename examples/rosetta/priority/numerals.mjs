import { withText } from './strings.mjs';

const romans = [
  [1990, 'MCMXC'],
  [2008, 'MMVIII'],
  [1666, 'MDCLXVI'],
  [1, 'I'],
  [4, 'IV'],
  [9, 'IX'],
  [40, 'XL'],
  [944, 'CMXLIV'],
  [3999, 'MMMCMXCIX'],
  [3888, 'MMMDCCCLXXXVIII'],
];
// Values and corresponding one- or two-character Roman tokens.
const tokens = [
  'M',
  'CM',
  'D',
  'CD',
  'C',
  'XC',
  'L',
  'XL',
  'X',
  'IX',
  'V',
  'IV',
  'I',
];
const values = '1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1';
const letters = tokens.join('');
const offsets = [
  0,
  ...tokens.map((_, i) => tokens.slice(0, i + 1).join('').length),
].join(', ');
const encode = withText({
  pageid: 1141,
  revision: 420278,
  name: 'roman',
  inputs: romans.map(([n]) => [n]),
  expected: romans.map(([, s]) => s),
  javascript: `function roman(n) {
  const values = [${values}];
  const starts = [${offsets}];
  const tokens = "${letters}";
  let result = "";
  let remaining = n;
  for (let i = 0; i < values.length; i++) {
    while (remaining >= values[i]) {
      result += ut_scalar_slice(tokens, starts[i], starts[i + 1]);
      remaining -= values[i];
    }
  }
  return result;
}`,
  python: `def roman(n):
    values = [${values}]
    starts = [${offsets}]
    tokens = "${letters}"
    result = ""
    remaining = n
    for i in range(len(values)):
        count = remaining // values[i]
        for j in range(count):
            result += ut_scalar_slice(tokens, starts[i], starts[i + 1])
        remaining = remaining % values[i]
    return result`,
  go: `func roman(n int) string {
    values := []int{${values}}
    starts := []int{${offsets}}
    tokens := "${letters}"
    result := ""
    remaining := n
    i := 0
    for remaining > 0 {
        if values[i] <= remaining {
            result += ut_scalar_slice(tokens, starts[i], starts[i + 1])
            remaining -= values[i]
        } else {
            i++
        }
    }
    return result
}`,
  rust: `fn roman(n: i64) -> String {
    let values = vec![${values}];
    let starts = vec![${offsets}];
    let tokens = "${letters}";
    let mut result = String::new();
    let mut rest = n;
    for i in 0..13 {
        let amount = values[i as usize];
        let part = ut_scalar_slice(tokens, starts[i as usize], starts[(i + 1) as usize]);
        while rest >= amount {
            result.push_str(&part);
            rest -= amount;
        }
    }
    return result;
}`,
});
const decode = withText({
  pageid: 6990,
  revision: 420292,
  name: 'arabic',
  inputs: romans.map(([, s]) => [s]),
  expected: romans.map(([n]) => n),
  javascript: `function arabic(text) {
  const values = [1, 5, 10, 50, 100, 500, 1000];
  let total = 0;
  let previous = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const ch = ut_scalar_at(text, i);
    for (let j = 0; j < 7; j++) {
      if (ut_scalar_compare(ch, ut_scalar_at("IVXLCDM", j)) === 0) {
        if (previous < values[j]) {
          total -= 2 * previous;
        }
        total += values[j];
        previous = values[j];
      }
    }
  }
  return total;
}`,
  python: `def arabic(text):
    values = [1, 5, 10, 50, 100, 500, 1000]
    pos = ut_scalar_length(text)
    right = 0
    total = 0
    while pos > 0:
        pos -= 1
        for i in range(7):
            if ut_scalar_at(text, pos) == ut_scalar_at("IVXLCDM", i):
                if values[i] < right:
                    total -= values[i]
                else:
                    total += values[i]
                right = values[i]
    return total`,
  go: `func arabic(text string) int {
    values := []int{1000, 500, 100, 50, 10, 5, 1}
    sum := 0
    prior := 0
    for i := 0; i < ut_scalar_length(text); i++ {
        j := 0
        for ut_scalar_at("MDCLXVI", j) != ut_scalar_at(text, i) {
            j++
        }
        if prior < values[j] {
            sum -= prior
        } else {
            sum += prior
        }
        prior = values[j]
    }
    return sum + prior
}`,
  rust: `fn arabic(text: &str) -> i64 {
    let values = vec![1, 5, 10, 50, 100, 500, 1000];
    let size = ut_scalar_length(text);
    let mut right = 0;
    let mut total = 0;
    for i in 0..size {
        let c = ut_scalar_at(text, size - i - 1);
        let mut j = 0;
        while ut_scalar_at("IVXLCDM", j) != c {
            j += 1;
        }
        let value = values[j as usize];
        if value < right {
            total -= value;
        } else {
            total += value;
        }
        right = value;
    }
    return total;
}`,
});

const numbers = [5, 50, 9000, 0, 1, 2, 255, 256, 1025];
const binary = withText({
  pageid: 7385,
  revision: 420559,
  name: 'binary',
  inputs: numbers.map((n) => [n]),
  expected: numbers.map((n) => n.toString(2)),
  javascript: `function binary(n) {
  let power = 1;
  while (power <= Math.floor(n / 2)) {
    power *= 2;
  }
  let output = "";
  while (power > 0) {
    if (Math.floor(n / power) % 2 === 0) {
      output += "0";
    } else {
      output += "1";
    }
    power = Math.floor(power / 2);
  }
  return output;
}`,
  python: `def binary(n):
    reverse = ""
    rest = n
    while rest > 0:
        reverse += ut_scalar_at("01", rest % 2)
        rest = rest // 2
    if n == 0:
        return "0"
    result = ""
    pos = ut_scalar_length(reverse)
    while pos > 0:
        pos -= 1
        result += ut_scalar_at(reverse, pos)
    return result`,
  go: `func binary(n int) string {
    value := n
    pos := 1
    for value / pos >= 2 {
        pos *= 2
    }
    result := ""
    for pos > 0 {
        if value >= pos {
            result += "1"
            value -= pos
        } else {
            result += "0"
        }
        pos = pos / 2
    }
    return result
}`,
  rust: `fn binary(n: i64) -> String {
    let mut power = 1;
    while power <= n / 2 {
        power *= 2;
    }
    let mut output = String::new();
    while power > 0 {
        output.push_str(&ut_scalar_at("01", n / power % 2));
        power = power / 2;
    }
    return output;
}`,
});

// Fixed-point representation. Each input is an integer count of
// thousandths in [0, 99999999], so 7.125 is passed exactly as 7125.
const fixed = withText({
  pageid: 402,
  revision: 412804,
  name: 'fixed',
  inputs: [[7125], [0], [1], [1000], [9980024], [99999999]],
  expected: [
    '00007.125',
    '00000.000',
    '00000.001',
    '00001.000',
    '09980.024',
    '99999.999',
  ],
  javascript: `function fixed(millis) {
  let result = "";
  let power = 10000000;
  for (let i = 0; i < 8; i++) {
    if (i === 5) {
      result += ".";
    }
    const digit = Math.floor(millis / power) % 10;
    result += ut_scalar_at("0123456789", digit);
    power = Math.floor(power / 10);
  }
  return result;
}`,
  python: `def fixed(millis):
    result = ""
    place = 10000000
    while place > 0:
        if place == 100:
            result += "."
        result += ut_scalar_at("0123456789", millis // place % 10)
        place = place // 10
    return result`,
  go: `func fixed(millis int) string {
    power := 10000000
    rest := millis
    line := ""
    for power > 0 {
        line += ut_scalar_at("0123456789", rest / power)
        if power == 1000 {
            line += "."
        }
        rest = rest % power
        power = power / 10
    }
    return line
}`,
  rust: `fn fixed(millis: i64) -> String {
    let mut result = String::new();
    let mut power = 10000000;
    for i in 0..8 {
        result.push_str(&ut_scalar_at("0123456789", millis / power % 10));
        if i == 4 {
            result.push_str(".");
        }
        power = power / 10;
    }
    return result;
}`,
});
export const numerals = [encode, decode, binary, fixed];
