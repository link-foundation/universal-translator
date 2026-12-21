// The definition and worked example exclude prime sums. Keep the empty
// subset so that testing n + sum also checks n itself. For these prefixes
// the largest total is 63,240. The separate segmented sieve in
// ../no-prime-sums.mjs checks the first ten terms and all their subsets.
export const noPrimeSums = {
  pageid: 21122,
  revision: 420929,
  name: 'sequence',
  inputs: [
    [2, 1, 1],
    [2, 1, 4],
    [2, 1, 8],
    [3, 2, 8],
    [2, 2, 8],
  ],
  expected: [
    '1',
    '1 8 24 25',
    '1 8 24 25 86 1260 1890 14136',
    '1 9 15 39 105 731 2805 59535',
    '1 8 24 86 90 780 5940 52350',
  ],
  javascript: `function sequence(first, step, count) {
  const composite = new Array(65536).fill(0);
  for (let d = 2; d * d < 65536; d++) {
    if (composite[d] === 0) {
      for (let k = d * d; k < 65536; k += d) composite[k] = 1;
    }
  }
  const sums = new Array(256).fill(0);
  sums[1] = 1;
  let size = 2;
  let out = "1";
  let found = 1;
  for (let n = first; found < count; n += step) {
    let i = 0;
    while (i < size && composite[n + sums[i]] === 1) i++;
    if (i === size) {
      for (let j = 0; j < size; j++) sums[size + j] = sums[j] + n;
      size *= 2;
      found++;
      out = \`\${out} \${n}\`;
    }
  }
  return out;
}`,
  python: `def sequence(first, step, count):
    composite = [0] * 65536
    for p in range(2, 256):
        if composite[p] == 0:
            for x in range(2 * p, 65536, p):
                composite[x] = 1
    totals = [0] * 256
    totals[1] = 1
    width = 2
    text = "1"
    n = first
    for term in range(1, count):
        i = 0
        while i < width:
            current = n + totals[i]
            if composite[current] == 0:
                i = 0
                n += step
            else:
                totals[width + i] = current
                i += 1
        width += width
        text = f"{text} {n}"
        n += step
    return text`,
  go: `func sequence(first int, step int, count int) string {
    composite := make([]int, 65536)
    for d := 2; d <= 255; d++ {
        if composite[d] == 0 {
            for j := d * d; j < 65536; j += d {
                composite[j] = 1
            }
        }
    }
    sums := make([]int, 256)
    sums[1] = 1
    used := 2
    out := "1"
    left := count - 1
    n := first
    for left > 0 {
        i := used
        for i > 0 && composite[n + sums[i - 1]] != 0 {
            i--
        }
        if i == 0 {
            for j := 0; j < used; j++ {
                sums[used + j] = n + sums[j]
            }
            used = 2 * used
            left--
            out = fmt.Sprintf("%v %v", out, n)
        }
        n += step
    }
    return out
}`,
  rust: `fn sequence(first: i64, step: i64, count: i64) -> String {
    let mut composite = vec![0; 65536];
    for prime in 2..256 {
        if composite[prime as usize] == 0 {
            let mut multiple = prime * prime;
            while multiple < 65536 {
                composite[multiple as usize] = 1;
                multiple += prime;
            }
        }
    }
    let mut totals = vec![0; 256];
    totals[1] = 1;
    let mut used = 2;
    let mut answer = String::from("1");
    let mut next = first;
    for _term in 1..count {
        let mut i = 0;
        while i < used {
            let sum = next + totals[i as usize];
            if composite[sum as usize] != 0 {
                totals[(used + i) as usize] = sum;
                i += 1;
            } else {
                next += step;
                i = 0;
            }
        }
        used = used * 2;
        answer = format!("{} {}", answer, next);
        next += step;
    }
    answer
}`,
};
