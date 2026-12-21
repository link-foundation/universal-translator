import { withText } from './strings.mjs';

// For every group of three, only the least significant nonzero component
// can be ordinal. The same rule applies to the scale suffix.
const words =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion trillion quadrillion'.split(
    ' '
  );
const ranks =
  'zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth thirtieth fortieth fiftieth sixtieth seventieth eightieth ninetieth hundredth thousandth millionth billionth trillionth quadrillionth'.split(
    ' '
  );
const dictionary = [...words, ...ranks];
const items = dictionary.map((w) => JSON.stringify(w)).join(', ');
const rustItems = dictionary.map((w) => `String::from("${w}")`).join(', ');
export const spelling = {
  javascript: `function spell(number, ordinal) {
  const names = [${items}];
  let out = "";
  let value = number;
  let scale = 28;
  let offset = ordinal * 34;
  if (value === 0) {
    return names[offset];
  }
  while (value > 0) {
    const group = value % 1000;
    const tail = group % 100;
    if (group > 0) {
      if (out !== "") {
        out = " " + out;
      }
      if (scale > 28) {
        out = " " + names[scale + offset] + out;
        offset = 0;
      }
      if (tail >= 20) {
        if (tail % 10 > 0) {
          out = "-" + names[tail % 10 + offset] + out;
          offset = 0;
        }
        out = names[18 + Math.floor(tail / 10) + offset] + out;
      } else if (tail > 0) {
        out = names[tail + offset] + out;
      }
      if (tail > 0) {
        offset = 0;
        if (group >= 100) {
          out = " " + out;
        }
      }
      if (group >= 100) {
        out = names[Math.floor(group / 100)] + " " + names[28 + offset] + out;
      }
      offset = 0;
    }
    value = Math.floor(value / 1000);
    scale++;
  }
  return out;
}`,
  python: `def spell(number, ordinal):
    names = [${items}]
    out = ""
    value = number
    scale = 28
    offset = ordinal * 34
    if value == 0:
        return names[offset]
    while value > 0:
        group = value % 1000
        tail = group % 100
        if group > 0:
            if out != "":
                out = " " + out
            if scale > 28:
                out = " " + names[scale + offset] + out
                offset = 0
            if tail >= 20:
                if tail % 10 > 0:
                    out = "-" + names[tail % 10 + offset] + out
                    offset = 0
                out = names[18 + tail // 10 + offset] + out
            elif tail > 0:
                out = names[tail + offset] + out
            if tail > 0:
                offset = 0
                if group >= 100:
                    out = " " + out
            if group >= 100:
                out = names[group // 100] + " " + names[28 + offset] + out
            offset = 0
        value = value // 1000
        scale += 1
    return out`,
  go: `func spell(number int, ordinal int) string {
  names := []string{${items}}
  out := ""
  value := number
  scale := 28
  offset := ordinal * 34
  if value == 0 {
    return names[offset]
  }
  for value > 0 {
    group := value % 1000
    tail := group % 100
    if group > 0 {
      if out != "" {
        out = " " + out
      }
      if scale > 28 {
        out = " " + names[scale + offset] + out
        offset = 0
      }
      if tail >= 20 {
        if tail % 10 > 0 {
          out = "-" + names[tail % 10 + offset] + out
          offset = 0
        }
        out = names[18 + tail / 10 + offset] + out
      } else if tail > 0 {
        out = names[tail + offset] + out
      }
      if tail > 0 {
        offset = 0
        if group >= 100 {
          out = " " + out
        }
      }
      if group >= 100 {
        out = names[group / 100] + " " + names[28 + offset] + out
      }
      offset = 0
    }
    value = value / 1000
    scale++
  }
  return out
}`,
  rust: `fn spell(number: i64, ordinal: i64) -> String {
  let names = vec![${rustItems}];
  let mut out = String::new();
  let mut value = number;
  let mut scale = 28;
  let mut offset = ordinal * 34;
  if value == 0 {
    return names[offset as usize].clone();
  }
  while value > 0 {
    let group = value % 1000;
    let tail = group % 100;
    if group > 0 {
      if out != "" {
        out = format!(" {}", out);
      }
      if scale > 28 {
        out = format!(" {}{}", names[(scale + offset) as usize], out);
        offset = 0;
      }
      if tail >= 20 {
        if tail % 10 > 0 {
          out = format!("-{}{}", names[(tail % 10 + offset) as usize], out);
          offset = 0;
        }
        out = format!("{}{}", names[(18 + tail / 10 + offset) as usize], out);
      } else if tail > 0 {
        out = format!("{}{}", names[(tail + offset) as usize], out);
      }
      if tail > 0 {
        offset = 0;
        if group >= 100 {
          out = format!(" {}", out);
        }
      }
      if group >= 100 {
        out = format!("{} {}{}", names[(group / 100) as usize], names[(28 + offset) as usize], out);
      }
      offset = 0;
    }
    value = value / 1000;
    scale += 1;
  }
  return out;
}`,
};
const cardinal = {
  pageid: 1396,
  revision: 415956,
  name: 'spell',
  ...spelling,
  inputs: [
    0, 1, 7, 10, 14, 20, 23, 99, 100, 101, 110, 999, 1001, 35040, 100100,
    999999, 1000000,
  ].map((n) => [n, 0]),
  expected: [
    'zero',
    'one',
    'seven',
    'ten',
    'fourteen',
    'twenty',
    'twenty-three',
    'ninety-nine',
    'one hundred',
    'one hundred one',
    'one hundred ten',
    'nine hundred ninety-nine',
    'one thousand one',
    'thirty-five thousand forty',
    'one hundred thousand one hundred',
    'nine hundred ninety-nine thousand nine hundred ninety-nine',
    'one million',
  ],
};
const ordinal = {
  pageid: 11743,
  revision: 417642,
  name: 'spell',
  ...spelling,
  inputs: [
    1, 2, 3, 4, 5, 11, 65, 100, 101, 272, 23456, 8007006005004003, 8, 9, 12, 20,
    1000, 2000000000,
  ].map((n) => [n, 1]),
  expected: [
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'eleventh',
    'sixty-fifth',
    'one hundredth',
    'one hundred first',
    'two hundred seventy-second',
    'twenty-three thousand four hundred fifty-sixth',
    'eight quadrillion seven trillion six billion five million four thousand third',
    'eighth',
    'ninth',
    'twelfth',
    'twentieth',
    'one thousandth',
    'two billionth',
  ],
};

export function nameOf(n) {
  if (n < 20) {
    return words[n];
  }
  const size = [1000000, 1000, 100, 10].find((base) => base <= n);
  const lead = Math.floor(n / size);
  const head =
    size === 10
      ? words[18 + lead]
      : `${nameOf(lead)} ${
          { 100: 'hundred', 1000: 'thousand', 1000000: 'million' }[size]
        }`;
  return head + (n % size ? (size === 10 ? '-' : ' ') + nameOf(n % size) : '');
}
const seeds = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 23, 100, 151, 20140, 800000, 999999,
];
function chain(n) {
  return n === 4
    ? 'four is magic.'
    : `${nameOf(n)} is ${nameOf(nameOf(n).length)}, ${chain(nameOf(n).length)}`;
}
const magic = withText({
  pageid: 11767,
  revision: 419048,
  name: 'magic',
  inputs: seeds.map((n) => [n]),
  expected: seeds.map(chain),
  javascript: `${spelling.javascript}\n\nfunction magic(number) {
  let n = number;
  let out = "";
  while (n !== 4) {
    const current = spell(n, 0);
    n = ut_scalar_length(current);
    out += current + " is " + spell(n, 0) + ", ";
  }
  return out + "four is magic.";
}`,
  python: `${spelling.python}\n\ndef magic(number):
    n = number
    out = ""
    while n != 4:
        current = spell(n, 0)
        n = ut_scalar_length(current)
        out += current + " is " + spell(n, 0) + ", "
    return out + "four is magic."`,
  go: `${spelling.go}\n\nfunc magic(number int) string {
  n := number
  out := ""
  for n != 4 {
    current := spell(n, 0)
    n = ut_scalar_length(current)
    out += current + " is " + spell(n, 0) + ", "
  }
  return out + "four is magic."
}`,
  rust: `${spelling.rust}\n\nfn magic(number: i64) -> String {
  let mut n = number;
  let mut out = String::new();
  while n != 4 {
    let current = spell(n, 0);
    n = ut_scalar_length(&current);
    out = format!("{}{} is {}, ", out, current, spell(n, 0));
  }
  return format!("{}four is magic.", out);
}`,
});
export const englishScales = [cardinal, ordinal, magic];
