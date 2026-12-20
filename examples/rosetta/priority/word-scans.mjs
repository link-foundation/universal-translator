import { withText } from './strings.mjs';

// Apply the ASCII conversions together so punctuation and numerals survive.
const lower = 'abcdefghijklmnopqrstuvwxyz';
const upper = lower.toUpperCase();
const examples = ['alphaBETA', 'Rosetta Code!', 'One2Three', '', lower + upper];
const cases = withText({
  pageid: 401,
  revision: 420343,
  name: 'cases',
  inputs: examples.map((t) => [t]),
  expected: examples.map((t) =>
    [
      t.toUpperCase(),
      t.toLowerCase(),
      t.replace(/[a-zA-Z]/g, (c) =>
        c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()
      ),
    ].join('\n')
  ),
  javascript: `function cases(text) {
  let caps = "";
  let small = "";
  let swapped = "";
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const c = ut_scalar_at(text, i);
    let hi = c;
    let lo = c;
    let flip = c;
    for (let j = 0; j < 26; j++) {
      if (c === ut_scalar_at("${lower}", j)) {
        hi = ut_scalar_at("${upper}", j);
        flip = hi;
      } else if (c === ut_scalar_at("${upper}", j)) {
        lo = ut_scalar_at("${lower}", j);
        flip = lo;
      }
    }
    caps += hi;
    small += lo;
    swapped += flip;
  }
  return caps + "\\n" + small + "\\n" + swapped;
}`,
  python: `def cases(text):
    caps = ""
    small = ""
    swapped = ""
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        hi = c
        lo = c
        flip = c
        for j in range(26):
            if c == ut_scalar_at("${lower}", j):
                hi = ut_scalar_at("${upper}", j)
                flip = hi
            elif c == ut_scalar_at("${upper}", j):
                lo = ut_scalar_at("${lower}", j)
                flip = lo
        caps += hi
        small += lo
        swapped += flip
    return caps + "\\n" + small + "\\n" + swapped`,
  go: `func cases(text string) string {
  caps := ""
  small := ""
  swapped := ""
  for i := 0; i < ut_scalar_length(text); i++ {
    c := ut_scalar_at(text, i)
    hi := c
    lo := c
    flip := c
    for j := 0; j < 26; j++ {
      if c == ut_scalar_at("${lower}", j) {
        hi = ut_scalar_at("${upper}", j)
        flip = hi
      } else if c == ut_scalar_at("${upper}", j) {
        lo = ut_scalar_at("${lower}", j)
        flip = lo
      }
    }
    caps += hi
    small += lo
    swapped += flip
  }
  return caps + "\\n" + small + "\\n" + swapped
}`,
  rust: `fn cases(text: &str) -> String {
  let mut caps = String::new();
  let mut small = String::new();
  let mut swapped = String::new();
  for i in 0..ut_scalar_length(text) {
    let c = ut_scalar_at(text, i);
    let mut hi = c.clone();
    let mut lo = c.clone();
    let mut flip = c.clone();
    for j in 0..26 {
      if c == ut_scalar_at("${lower}", j) {
        hi = ut_scalar_at("${upper}", j);
        flip = hi.clone();
      } else if c == ut_scalar_at("${upper}", j) {
        lo = ut_scalar_at("${lower}", j);
        flip = lo.clone();
      }
    }
    caps.push_str(&hi);
    small.push_str(&lo);
    swapped.push_str(&flip);
  }
  return format!("{}\\n{}\\n{}", caps, small, swapped);
}`,
});

// Signed decimal strings shared across the four parsers, including a
// leading or trailing radix point and an optional signed exponent.
// State columns are digit, sign, dot, exponent. State 9 means invalid.
const transitions = [
  '2139',
  '2939',
  '2945',
  '4999',
  '4995',
  '7699',
  '7999',
  '7999',
]
  .join('')
  .split('')
  .join(', ');
const decimals = [
  '0',
  '-0',
  '3.14',
  '-.5',
  '+.8',
  '1.',
  '2.e9',
  '0123',
  '12E-2',
  '-1.0e+12',
  '.6E5',
  '',
  ' ',
  '+',
  '-.',
  'e5',
  '12e',
  '--1',
  '1+2',
  '3e-',
  '3e.2',
  '2e1.0',
  '5e3E2',
  '..7',
  '7..',
  '12x',
  'NaN',
  '3 4',
  '４',
];
const numeric = withText({
  pageid: 117,
  revision: 419014,
  name: 'numeric',
  predicates: true,
  inputs: decimals.map((t) => [t]),
  expected: decimals.map((t) =>
    Number(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(t))
  ),
  javascript: `function numeric(text) {
  const table = [${transitions}];
  let state = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const c = ut_scalar_at(text, i);
    let column = 0;
    if (c === "+" || c === "-") {
      column = 1;
    } else if (c === ".") {
      column = 2;
    } else if (c === "e" || c === "E") {
      column = 3;
    } else if (ut_scalar_compare(c, "0") < 0 || ut_scalar_compare(c, "9") > 0) {
      return false;
    }
    state = table[state * 4 + column];
    if (state === 9) {
      return false;
    }
  }
  return state === 2 || state === 4 || state === 7;
}`,
  python: `def numeric(text):
    table = [${transitions}]
    state = 0
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        column = 0
        if c == "+" or c == "-":
            column = 1
        elif c == ".":
            column = 2
        elif c == "e" or c == "E":
            column = 3
        elif ut_scalar_compare(c, "0") < 0 or ut_scalar_compare(c, "9") > 0:
            return False
        state = table[state * 4 + column]
        if state == 9:
            return False
    return state == 2 or state == 4 or state == 7`,
  go: `func numeric(text string) bool {
  table := []int{${transitions}}
  state := 0
  for i := 0; i < ut_scalar_length(text); i++ {
    c := ut_scalar_at(text, i)
    column := 0
    if c == "+" || c == "-" {
      column = 1
    } else if c == "." {
      column = 2
    } else if c == "e" || c == "E" {
      column = 3
    } else if ut_scalar_compare(c, "0") < 0 || ut_scalar_compare(c, "9") > 0 {
      return false
    }
    state = table[state * 4 + column]
    if state == 9 {
      return false
    }
  }
  return state == 2 || state == 4 || state == 7
}`,
  rust: `fn numeric(text: &str) -> bool {
  let table = vec![${transitions}];
  let mut state = 0;
  for i in 0..ut_scalar_length(text) {
    let c = ut_scalar_at(text, i);
    let mut column = 0;
    if c == "+" || c == "-" {
      column = 1;
    } else if c == "." {
      column = 2;
    } else if c == "e" || c == "E" {
      column = 3;
    } else if ut_scalar_compare(&c, "0") < 0 || ut_scalar_compare(&c, "9") > 0 {
      return false;
    }
    state = table[(state * 4 + column) as usize];
    if state == 9 {
      return false;
    }
  }
  return state == 2 || state == 4 || state == 7;
}`,
});

// Whole English words with lower, title and upper forms. Resolve "her"
// as a possessive before a following word and an object at punctuation.
// The same boundary distinguishes possessive determiner and standalone "his".
const pairs = [
  'he she',
  'his her',
  'man woman',
  'men women',
  'boy girl',
  'boys girls',
  'father mother',
  'son daughter',
  'brother sister',
  'husband wife',
  'king queen',
  'himself herself',
  'uncle aunt',
  'nephew niece',
  'grandfather grandmother',
  'grandson granddaughter',
  'male female',
  'dad mom',
  'gentleman lady',
  'actor actress',
  'sir madam',
  'prince princess',
  'boyfriend girlfriend',
  'widower widow',
  'mr mrs',
  'him her',
  'his hers',
];
const variants = pairs
  .flatMap((pair) => [
    pair,
    pair.replace(/\b[a-z]/g, (c) => c.toUpperCase()),
    pair.toUpperCase(),
  ])
  .flatMap((pair) => pair.split(' '));
const forms = variants.map((s) => JSON.stringify(s)).join(', ');
const rustForms = variants.map((s) => `String::from("${s}")`).join(', ');
const limit = variants.length - 12;
const swap = withText({
  pageid: 8971,
  revision: 414444,
  name: 'rev_gender',
  inputs: [
    'She was a soul stripper. She took my heart!',
    'Her brother saw him.',
    'He took his dog with him.',
    'She saw her.',
    'The queen and the prince.',
    'His book is hers.',
    'HE and SHE',
    'Herself? Himself!',
    'the shell and the shelf',
    '',
  ].map((s) => [s]),
  expected: [
    'He was a soul stripper. He took my heart!',
    'His sister saw her.',
    'She took her dog with her.',
    'He saw him.',
    'The king and the princess.',
    'Her book is his.',
    'SHE and HE',
    'Himself? Herself!',
    'the shell and the shelf',
    '',
  ],
  javascript: `function rev_gender(text) {
  const forms = [${forms}];
  const n = ut_scalar_length(text);
  let start = 0;
  let out = "";
  for (let i = 0; i <= n; i++) {
    const c = ut_scalar_at(text, i);
    if (i === n || ut_scalar_compare(c, "A") < 0 || ut_scalar_compare(c, "z") > 0 || (ut_scalar_compare(c, "Z") > 0 && ut_scalar_compare(c, "a") < 0)) {
      const word = ut_scalar_slice(text, start, i);
      let replacement = word;
      for (let j = 0; j < forms.length; j++) {
        if (word === forms[j] && (j < ${limit} || c !== " " || (j < ${limit + 6} && j % 2 === 0) || (j >= ${limit + 6} && j % 2 === 1))) {
          replacement = forms[j + 1 - 2 * (j % 2)];
        }
      }
      out += replacement + c;
      start = i + 1;
    }
  }
  return out;
}`,
  python: `def rev_gender(text):
    forms = [${forms}]
    n = ut_scalar_length(text)
    start = 0
    out = ""
    for i in range(n + 1):
        c = ut_scalar_at(text, i)
        if i == n or ut_scalar_compare(c, "A") < 0 or ut_scalar_compare(c, "z") > 0 or (ut_scalar_compare(c, "Z") > 0 and ut_scalar_compare(c, "a") < 0):
            word = ut_scalar_slice(text, start, i)
            replacement = word
            for j in range(len(forms)):
                if word == forms[j] and (j < ${limit} or c != " " or (j < ${limit + 6} and j % 2 == 0) or (j >= ${limit + 6} and j % 2 == 1)):
                    replacement = forms[j + 1 - 2 * (j % 2)]
            out += replacement + c
            start = i + 1
    return out`,
  go: `func rev_gender(text string) string {
  forms := []string{${forms}}
  n := ut_scalar_length(text)
  start := 0
  out := ""
  for i := 0; i <= n; i++ {
    c := ut_scalar_at(text, i)
    if i == n || ut_scalar_compare(c, "A") < 0 || ut_scalar_compare(c, "z") > 0 || (ut_scalar_compare(c, "Z") > 0 && ut_scalar_compare(c, "a") < 0) {
      word := ut_scalar_slice(text, start, i)
      replacement := word
      for j := 0; j < len(forms); j++ {
        if word == forms[j] && (j < ${limit} || c != " " || (j < ${limit + 6} && j % 2 == 0) || (j >= ${limit + 6} && j % 2 == 1)) {
          replacement = forms[j + 1 - 2 * (j % 2)]
        }
      }
      out += replacement + c
      start = i + 1
    }
  }
  return out
}`,
  rust: `fn rev_gender(text: &str) -> String {
  let forms = vec![${rustForms}];
  let n = ut_scalar_length(text);
  let mut start = 0;
  let mut out = String::new();
  for i in 0..n + 1 {
    let c = ut_scalar_at(text, i);
    if i == n || ut_scalar_compare(&c, "A") < 0 || ut_scalar_compare(&c, "z") > 0 || (ut_scalar_compare(&c, "Z") > 0 && ut_scalar_compare(&c, "a") < 0) {
      let word = ut_scalar_slice(text, start, i);
      let mut replacement = word.clone();
      for j in 0..forms.len() as i64 {
        if word == forms[j as usize] && (j < ${limit} || c != " " || (j < ${limit + 6} && j % 2 == 0) || (j >= ${limit + 6} && j % 2 == 1)) {
          replacement = forms[(j + 1 - 2 * (j % 2)) as usize].clone();
        }
      }
      out.push_str(&replacement);
      out.push_str(&c);
      start = i + 1;
    }
  }
  return out;
}`,
});
export const wordScans = [cases, numeric, swap];
