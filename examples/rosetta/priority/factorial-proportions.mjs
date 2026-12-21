// The references use base 10000 and skip complete trailing groups
// of zeros. Truncating each ratio at 11 decimals bounds mean error
// by 1e-11. Verify that both endpoints round alike at 8 decimals.
// Compare with printed BigInt digits through 1000 and a second
// calculation using ten-digit chunks, counting NONZERO characters
// over every chunk. For the larger runs also check the published
// nine-place reference in revision 418217 (11l).
function means(inputs) {
  const nonzero = new Uint8Array(100000);
  for (let i = 1; i < nonzero.length; i++) {
    nonzero[i] = String(i).replaceAll('0', '').length;
  }
  const chunks = [1];
  const published = new Map([
    [100, '0.246753186'],
    [1000, '0.203544551'],
    [10000, '0.173003848'],
  ]);
  let n = 0,
    factorial = 1n,
    sum = 0;
  return inputs.map(([limit]) => {
    while (n < limit) {
      n++;
      let carry = 0,
        used = 0;
      for (let j = 0; j < chunks.length || carry; j++) {
        const value = (chunks[j] ?? 0) * n + carry;
        carry = Math.floor(value / 1e10);
        const block = value % 1e10;
        chunks[j] = block;
        used += nonzero[block % 1e5] + nonzero[Math.floor(block / 1e5)];
      }
      const length = (chunks.length - 1) * 10 + String(chunks.at(-1)).length;
      const zeros = length - used;
      if (n <= 1000) {
        factorial *= BigInt(n);
        const printed = String(factorial);
        if (
          printed.length !== length ||
          printed.split('0').length - 1 !== zeros
        ) {
          throw Error('Incorrect factorial digit count');
        }
      }
      sum += zeros / length;
    }
    const mean = sum / n;
    if (published.has(n) && mean.toFixed(9) !== published.get(n)) {
      throw Error(`Published mean mismatch ${n} ${mean}`);
    }
    if ((mean - 1e-11).toFixed(8) !== (mean + 1e-11).toFixed(8)) {
      throw Error('Increase precision');
    }
    return mean.toFixed(8);
  });
}
const inputs = [[6], [25], [100], [1000], [10000]];
const task = {
  pageid: 13672,
  revision: 418217,
  inputs,
  expected: means(inputs),
  name: `zeroMean`,
  javascript: `function zeroMean(limit) {
  const zeros = new Array(10000).fill(0);
  zeros[0] = 4;
  for (let i = 1; i < 10000; i++) {
    const prefix = Math.floor(i / 10);
    let amount = zeros[prefix];
    if (i % 10 !== 0) {
      amount -= 1;
    }
    zeros[i] = amount;
  }
  const groups = new Array(limit + 1).fill(0);
  groups[0] = 1;
  let start = 0;
  let length = 1;
  let sum = 0;
  for (let n = 1; n < limit + 1; n++) {
    let carry = 0;
    let count = start * 4;
    for (let j = start; j < length; j++) {
      const value = groups[j] * n + carry;
      const block = value % 10000;
      carry = Math.floor(value / 10000);
      groups[j] = block;
      count += zeros[block];
    }
    if (carry > 0) {
      groups[length] = carry;
      length += 1;
      count += zeros[carry];
    }
    while (groups[start] === 0) {
      start += 1;
    }
    const top = groups[length - 1];
    let digits = length * 4;
    let place = 1000;
    while (top < place) {
      count -= 1;
      digits -= 1;
      place = Math.floor(place / 10);
    }
    sum += Math.floor(count * 100000000000 / digits);
  }
  const average = Math.floor(sum / limit);
  const rounded = Math.floor((average + 500) / 1000);
  let out = "";
  out += "0.";
  let scale = 10000000;
  while (scale > 0) {
    const digit = Math.floor(rounded / scale) % 10;
    out = \`\${out}\${digit}\`;
    scale = Math.floor(scale / 10);
  }
  return out;
}`,
  python: `def zeroMean(limit):
    zeros = [0] * (10000)
    zeros[0] = 4
    for i in range(1, 10000):
        prefix = i // 10
        amount = zeros[prefix]
        if i % 10 != 0:
            amount -= 1
        zeros[i] = amount
    groups = [0] * (limit + 1)
    groups[0] = 1
    start = 0
    length = 1
    sum = 0
    for n in range(1, limit + 1):
        carry = 0
        count = start * 4
        for j in range(start, length):
            value = groups[j] * n + carry
            block = value % 10000
            carry = value // 10000
            groups[j] = block
            count += zeros[block]
        if carry > 0:
            groups[length] = carry
            length += 1
            count += zeros[carry]
        while groups[start] == 0:
            start += 1
        top = groups[length - 1]
        digits = length * 4
        place = 1000
        while top < place:
            count -= 1
            digits -= 1
            place = place // 10
        sum += count * 100000000000 // digits
    average = sum // limit
    rounded = (average + 500) // 1000
    out = ""
    out += "0."
    scale = 10000000
    while scale > 0:
        digit = rounded // scale % 10
        out = f"{out}{digit}"
        scale = scale // 10
    return out`,
  go: `func zeroMean(limit int) string {
  zeros := make([]int, 10000)
  zeros[0] = 4
  for i := 1; i < 10000; i++ {
    prefix := i / 10
    amount := zeros[prefix]
    if i % 10 != 0 {
      amount -= 1
    }
    zeros[i] = amount
  }
  groups := make([]int, limit + 1)
  groups[0] = 1
  start := 0
  length := 1
  sum := 0
  for n := 1; n < limit + 1; n++ {
    carry := 0
    count := start * 4
    for j := start; j < length; j++ {
      value := groups[j] * n + carry
      block := value % 10000
      carry = value / 10000
      groups[j] = block
      count += zeros[block]
    }
    if carry > 0 {
      groups[length] = carry
      length += 1
      count += zeros[carry]
    }
    for groups[start] == 0 {
      start += 1
    }
    top := groups[length - 1]
    digits := length * 4
    place := 1000
    for top < place {
      count -= 1
      digits -= 1
      place = place / 10
    }
    sum += count * 100000000000 / digits
  }
  average := sum / limit
  rounded := (average + 500) / 1000
  out := ""
  out += "0."
  scale := 10000000
  for scale > 0 {
    digit := rounded / scale % 10
    out = fmt.Sprintf("%v%v", out, digit)
    scale = scale / 10
  }
  return out
}`,
  rust: `fn zeroMean(limit: i64) -> String {
  let mut zeros = vec![0; (10000) as usize];
  zeros[(0) as usize] = 4;
  for i in 1..10000 {
    let prefix = i / 10;
    let mut amount = zeros[(prefix) as usize];
    if i % 10 != 0 {
      amount -= 1;
    }
    zeros[(i) as usize] = amount;
  }
  let mut groups = vec![0; (limit + 1) as usize];
  groups[(0) as usize] = 1;
  let mut start = 0;
  let mut length = 1;
  let mut sum: i64 = 0;
  for n in 1..limit + 1 {
    let mut carry = 0;
    let mut count = start * 4;
    for j in start..length {
      let value = groups[(j) as usize] * n + carry;
      let block = value % 10000;
      carry = value / 10000;
      groups[(j) as usize] = block;
      count += zeros[(block) as usize];
    }
    if carry > 0 {
      groups[(length) as usize] = carry;
      length += 1;
      count += zeros[(carry) as usize];
    }
    while groups[(start) as usize] == 0 {
      start += 1;
    }
    let top = groups[(length - 1) as usize];
    let mut digits = length * 4;
    let mut place = 1000;
    while top < place {
      count -= 1;
      digits -= 1;
      place = place / 10;
    }
    sum += count * 100000000000 / digits;
  }
  let average = sum / limit;
  let rounded = (average + 500) / 1000;
  let mut out = String::new();
  out.push_str("0.");
  let mut scale = 10000000;
  while scale > 0 {
    let digit = rounded / scale % 10;
    out = format!("{}{}", out, digit);
    scale = scale / 10;
  }
  return out;
}`,
};
export const factorialProportions = [task];
