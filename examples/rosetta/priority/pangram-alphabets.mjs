import { withText } from './strings.mjs';
// Build an indexable alphabet from pangrams, without relying on the
// host encoding or listing individual letters. Inputs are required
// to contain the requested alphabet. Report an incomplete source.
const examples = [
  'the quick brown fox jumps over the lazy dog',
  'pack my box with five dozen liquor jugs',
  'sphinx of black quartz, judge my vow!',
  'an incomplete alphabet',
];
const sources = withText({
  name: `alphabet`,
  javascript: `function alphabet(text, first, last) {
  const n = ut_scalar_length(text);
  const positions = new Array(n).fill(0);
  let size = 0;
  for (let i = 0; i < n; i++) {
    const ch = ut_scalar_at(text, i);
    if (ut_scalar_compare(ch, first) >= 0 && ut_scalar_compare(ch, last) <= 0) {
      let j = 0;
      let less = 1;
      while (j < size && less === 1) {
        const index = positions[j];
        if (ut_scalar_compare(ut_scalar_at(text, index), ch) < 0) {
          j += 1;
        } else {
          less = 0;
        }
      }
      let take = 1;
      if (j < size) {
        const offset = positions[j];
        if (ut_scalar_compare(ut_scalar_at(text, offset), ch) === 0) {
          take = 0;
        }
      }
      if (take === 1) {
        let k = size;
        while (k > j) {
          positions[k] = positions[k - 1];
          k -= 1;
        }
        positions[j] = i;
        size += 1;
      }
    }
  }
  let out = "";
  if (size === 26) {
    for (let p = 0; p < size; p++) {
      const slot = positions[p];
      out += ut_scalar_at(text, slot);
    }
  } else {
    out += "incomplete";
  }
  return out;
}`,
  python: `def alphabet(text, first, last):
    n = ut_scalar_length(text)
    positions = [0] * (n)
    size = 0
    for i in range(0, n):
        ch = ut_scalar_at(text, i)
        if ut_scalar_compare(ch, first) >= 0 and ut_scalar_compare(ch, last) <= 0:
            j = 0
            less = 1
            while j < size and less == 1:
                index = positions[j]
                if ut_scalar_compare(ut_scalar_at(text, index), ch) < 0:
                    j += 1
                else:
                    less = 0
            take = 1
            if j < size:
                offset = positions[j]
                if ut_scalar_compare(ut_scalar_at(text, offset), ch) == 0:
                    take = 0
            if take == 1:
                k = size
                while k > j:
                    positions[k] = positions[k - 1]
                    k -= 1
                positions[j] = i
                size += 1
    out = ""
    if size == 26:
        for p in range(0, size):
            slot = positions[p]
            out += ut_scalar_at(text, slot)
    else:
        out += "incomplete"
    return out`,
  go: `func alphabet(text string, first string, last string) string {
  n := ut_scalar_length(text)
  positions := make([]int, n)
  size := 0
  for i := 0; i < n; i++ {
    ch := ut_scalar_at(text, i)
    if ut_scalar_compare(ch, first) >= 0 && ut_scalar_compare(ch, last) <= 0 {
      j := 0
      less := 1
      for j < size && less == 1 {
        index := positions[j]
        if ut_scalar_compare(ut_scalar_at(text, index), ch) < 0 {
          j += 1
        } else {
          less = 0
        }
      }
      take := 1
      if j < size {
        offset := positions[j]
        if ut_scalar_compare(ut_scalar_at(text, offset), ch) == 0 {
          take = 0
        }
      }
      if take == 1 {
        k := size
        for k > j {
          positions[k] = positions[k - 1]
          k -= 1
        }
        positions[j] = i
        size += 1
      }
    }
  }
  out := ""
  if size == 26 {
    for p := 0; p < size; p++ {
      slot := positions[p]
      out += ut_scalar_at(text, slot)
    }
  } else {
    out += "incomplete"
  }
  return out
}`,
  rust: `fn alphabet(text: &str, first: &str, last: &str) -> String {
  let n = ut_scalar_length(text);
  let mut positions = vec![0; (n) as usize];
  let mut size = 0;
  for i in 0..n {
    let ch = ut_scalar_at(text, i);
    if ut_scalar_compare(&ch, first) >= 0 && ut_scalar_compare(&ch, last) <= 0 {
      let mut j = 0;
      let mut less = 1;
      while j < size && less == 1 {
        let index = positions[(j) as usize];
        if ut_scalar_compare(&ut_scalar_at(text, index), &ch) < 0 {
          j += 1;
        } else {
          less = 0;
        }
      }
      let mut take = 1;
      if j < size {
        let offset = positions[(j) as usize];
        if ut_scalar_compare(&ut_scalar_at(text, offset), &ch) == 0 {
          take = 0;
        }
      }
      if take == 1 {
        let mut k = size;
        while k > j {
          positions[(k) as usize] = positions[(k - 1) as usize];
          k -= 1;
        }
        positions[(j) as usize] = i;
        size += 1;
      }
    }
  }
  let mut out = String::new();
  if size == 26 {
    for p in 0..size {
      let slot = positions[(p) as usize];
      out.push_str(&ut_scalar_at(text, slot));
    }
  } else {
    out.push_str("incomplete");
  }
  return out;
}`,
});
function reference([text, first]) {
  const alphabet = Array.from({ length: 26 }, (_, i) =>
    String.fromCodePoint(i + first.codePointAt(0))
  );
  return alphabet.every((c) => text.includes(c))
    ? alphabet.join('')
    : 'incomplete';
}
const samples = examples.map((s) => [s, 'a', 'z']);
const mixed = examples.flatMap((s) => [
  [`${s} ${s.toUpperCase()}`, 'A', 'Z'],
  [`${s.toUpperCase()} ${s}`, 'a', 'z'],
]);
const lowercase = {
  pageid: 9670,
  revision: 418063,
  ...sources,
  inputs: samples,
  expected: samples.map(reference),
};
const cases = {
  pageid: 10038,
  revision: 420515,
  ...sources,
  inputs: mixed,
  expected: mixed.map(reference),
};
export const pangramAlphabets = [lowercase, cases];
