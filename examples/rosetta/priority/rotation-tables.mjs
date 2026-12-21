import { withText } from './strings.mjs';

// A single reserved sentinel makes the rotation ending in it unique.
// Forward sorting uses rotation ranks. The inverse follows stable occurrence
// ranks from the last column to the first, reconstructing from right to left.
const texts = [
  'banana',
  'appellee',
  'dogwood',
  'TO BE OR NOT TO BE OR WANT TO BE OR NOT?',
  'SIX.MIXED.PIXIES.SIFT.SIXTY.PIXIE.DUST.BOXES',
  '',
  'x',
  'aaaa',
  '🍁猫🍁',
];
const bwt = withText({
  pageid: 12027,
  revision: 419299,
  name: 'transform',
  inputs: texts.map((t) => [t]),
  expected: texts.map((t) => {
    const chars = [...t, '$'];
    const rows = chars.map((_, i) =>
      chars.slice(i).concat(chars.slice(0, i)).join('')
    );
    return `${rows
      .sort()
      .map((r) => [...r].at(-1))
      .join('')} => ${t}`;
  }),
  javascript: `function transform(text) {
  const full = text + "$";
  const n = ut_scalar_length(full);
  const order = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const row = ut_scalar_slice(full, i, n) + ut_scalar_slice(full, 0, i);
    let rank = 0;
    for (let j = 0; j < n; j++) {
      const other = ut_scalar_slice(full, j, n) + ut_scalar_slice(full, 0, j);
      if (ut_scalar_compare(other, row) < 0) {
        rank++;
      }
    }
    order[rank] = (i + n - 1) % n;
  }
  let last = "";
  let pos = 0;
  for (let k = 0; k < n; k++) {
    last += ut_scalar_at(full, order[k]);
    if (ut_scalar_at(last, k) === "$") {
      pos = k;
    }
  }
  let restored = "";
  for (let step = 1; step < n; step++) {
    const c = ut_scalar_at(last, pos);
    let next = 0;
    for (let p = 0; p < n; p++) {
      const cmp = ut_scalar_compare(ut_scalar_at(last, p), c);
      if (cmp < 0 || (cmp === 0 && p < pos)) {
        next++;
      }
    }
    pos = next;
    restored = ut_scalar_at(last, pos) + restored;
  }
  return last + " => " + restored;
}`,
  python: `def transform(text):
    full = text + "$"
    n = ut_scalar_length(full)
    order = [0] * n
    for i in range(n):
        row = ut_scalar_slice(full, i, n) + ut_scalar_slice(full, 0, i)
        rank = 0
        for j in range(n):
            other = ut_scalar_slice(full, j, n) + ut_scalar_slice(full, 0, j)
            if ut_scalar_compare(other, row) < 0:
                rank += 1
        order[rank] = (i + n - 1) % n
    last = ""
    pos = 0
    for k in range(n):
        last += ut_scalar_at(full, order[k])
        if ut_scalar_at(last, k) == "$":
            pos = k
    restored = ""
    for step in range(1, n):
        c = ut_scalar_at(last, pos)
        next_pos = 0
        for p in range(n):
            cmp = ut_scalar_compare(ut_scalar_at(last, p), c)
            if cmp < 0 or (cmp == 0 and p < pos):
                next_pos += 1
        pos = next_pos
        restored = ut_scalar_at(last, pos) + restored
    return last + " => " + restored`,
  go: `func transform(text string) string {
  full := text + "$"
  n := ut_scalar_length(full)
  order := make([]int, n)
  for i := 0; i < n; i++ {
    row := ut_scalar_slice(full, i, n) + ut_scalar_slice(full, 0, i)
    rank := 0
    for j := 0; j < n; j++ {
      other := ut_scalar_slice(full, j, n) + ut_scalar_slice(full, 0, j)
      if ut_scalar_compare(other, row) < 0 {
        rank++
      }
    }
    order[rank] = (i + n - 1) % n
  }
  last := ""
  pos := 0
  for k := 0; k < n; k++ {
    last += ut_scalar_at(full, order[k])
    if ut_scalar_at(last, k) == "$" {
      pos = k
    }
  }
  restored := ""
  for step := 1; step < n; step++ {
    c := ut_scalar_at(last, pos)
    next := 0
    for p := 0; p < n; p++ {
      cmp := ut_scalar_compare(ut_scalar_at(last, p), c)
      if cmp < 0 || (cmp == 0 && p < pos) {
        next++
      }
    }
    pos = next
    restored = ut_scalar_at(last, pos) + restored
  }
  return last + " => " + restored
}`,
  rust: `fn transform(text: &str) -> String {
  let full = format!("{}$", text);
  let n = ut_scalar_length(&full);
  let mut order = vec![0; n as usize];
  for i in 0..n {
    let row = format!("{}{}", ut_scalar_slice(&full, i, n), ut_scalar_slice(&full, 0, i));
    let mut rank = 0;
    for j in 0..n {
      let other = format!("{}{}", ut_scalar_slice(&full, j, n), ut_scalar_slice(&full, 0, j));
      if ut_scalar_compare(&other, &row) < 0 {
        rank += 1;
      }
    }
    order[rank as usize] = (i + n - 1) % n;
  }
  let mut last = String::new();
  let mut pos = 0;
  for k in 0..n {
    last.push_str(&ut_scalar_at(&full, order[k as usize]));
    if ut_scalar_at(&last, k) == "$" {
      pos = k;
    }
  }
  let mut restored = String::new();
  for _step in 1..n {
    let c = ut_scalar_at(&last, pos);
    let mut next = 0;
    for p in 0..n {
      let cmp = ut_scalar_compare(&ut_scalar_at(&last, p), &c);
      if cmp < 0 || (cmp == 0 && p < pos) {
        next += 1;
      }
    }
    pos = next;
    restored = format!("{}{}", ut_scalar_at(&last, pos), restored);
  }
  return format!("{} => {}", last, restored);
}`,
});
export const rotationTables = [bwt];
