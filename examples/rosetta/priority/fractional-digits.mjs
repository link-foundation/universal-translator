// Count just fractional digits. The programs use a factorial radix
// spigot in blocks of five. Compare with exact rational partial sums
// whose lower and upper bounds give the same truncated decimal.
function decimal([places]) {
  const unit = 10n ** BigInt(places);
  let numerator = 1n,
    denominator = 1n;
  for (let k = 1n; k <= BigInt(places + 10); k++) {
    numerator = numerator * k + 1n;
    denominator *= k;
  }
  const low = (numerator * unit) / denominator;
  if (low !== ((numerator + 1n) * unit) / denominator) {
    throw Error('Insufficient precision');
  }
  const digits = String(low).slice(1);
  return Array.from(
    { length: 10 },
    (_, i) => digits.split(String(i)).length - 1
  ).join(' ');
}
const inputs = [[10], [100], [1000], [4000]];
const frequency = {
  pageid: 21041,
  revision: 420808,
  inputs,
  expected: inputs.map(decimal),
  name: `frequency`,
  javascript: `function frequency(places) {
  const size = places + 10;
  const remain = new Array(size + 1).fill(0);
  for (let i = 2; i < size + 1; i++) {
    remain[i] = 1;
  }
  const counts = new Array(10).fill(0);
  let done = 0;
  while (done < places) {
    let carry = 0;
    let j = size;
    while (j > 1) {
      const total = remain[j] * 100000 + carry;
      remain[j] = total % j;
      carry = Math.floor(total / j);
      j -= 1;
    }
    for (let step = 0; step < 5; step++) {
      counts[carry % 10] += 1;
      carry = Math.floor(carry / 10);
    }
    done += 5;
  }
  let out = "";
  for (let k = 0; k < 10; k++) {
    if (k > 0) {
      out += " ";
    }
    const count = counts[k];
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def frequency(places):
    size = places + 10
    remain = [0] * (size + 1)
    for i in range(2, size + 1):
        remain[i] = 1
    counts = [0] * (10)
    done = 0
    while done < places:
        carry = 0
        j = size
        while j > 1:
            total = remain[j] * 100000 + carry
            remain[j] = total % j
            carry = total // j
            j -= 1
        for step in range(0, 5):
            counts[carry % 10] += 1
            carry = carry // 10
        done += 5
    out = ""
    for k in range(0, 10):
        if k > 0:
            out += " "
        count = counts[k]
        out = f"{out}{count}"
    return out`,
  go: `func frequency(places int) string {
  size := places + 10
  remain := make([]int, size + 1)
  for i := 2; i < size + 1; i++ {
    remain[i] = 1
  }
  counts := make([]int, 10)
  done := 0
  for done < places {
    carry := 0
    j := size
    for j > 1 {
      total := remain[j] * 100000 + carry
      remain[j] = total % j
      carry = total / j
      j -= 1
    }
    for step := 0; step < 5; step++ {
      counts[carry % 10] += 1
      carry = carry / 10
    }
    done += 5
  }
  out := ""
  for k := 0; k < 10; k++ {
    if k > 0 {
      out += " "
    }
    count := counts[k]
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn frequency(places: i64) -> String {
  let size = places + 10;
  let mut remain = vec![0; (size + 1) as usize];
  for i in 2..size + 1 {
    remain[(i) as usize] = 1;
  }
  let mut counts = vec![0; (10) as usize];
  let mut done = 0;
  while done < places {
    let mut carry = 0;
    let mut j = size;
    while j > 1 {
      let total = remain[(j) as usize] * 100000 + carry;
      remain[(j) as usize] = total % j;
      carry = total / j;
      j -= 1;
    }
    for _step in 0..5 {
      counts[(carry % 10) as usize] += 1;
      carry = carry / 10;
    }
    done += 5;
  }
  let mut out = String::new();
  for k in 0..10 {
    if k > 0 {
      out.push_str(" ");
    }
    let count = counts[(k) as usize];
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
export const fractionalDigits = [frequency];
