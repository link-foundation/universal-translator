// Independent convolution: point zero stands alone, or its chord
// leaves two independent intervals of sizes k and n - k - 2.
function count() {
  const terms = [];
  const rows = [];
  while (true) {
    const n = terms.length;
    let total = n === 0 ? 1 : terms[n - 1];
    for (let k = 0; k <= n - 2; k++) {
      total += terms[k] * terms[n - k - 2];
    }
    if (total > 2147483647) {
      return rows;
    }
    terms.push(total);
    let prime = total > 1;
    for (let d = 2; prime && d * d <= total; d++) {
      if (total % d === 0) {
        prime = false;
      }
    }
    rows.push(total, Number(prime));
  }
}
export const motzkinTerms = {
  pageid: 13800,
  revision: 419091,
  expected: count(),
  js: `let prior = 1;
let current = 1;
for (let n = 0; n < 24; n++) {
  if (n > 1) {
    let a = 2 * n + 1;
    let b = 3 * n - 3;
    let d = n + 2;
    let whole = Math.trunc(current / d) * a + Math.trunc(prior / d) * b;
    let rest = current % d * a + prior % d * b;
    let next = whole + Math.trunc(rest / d);
    prior = current;
    current = next;
  }
  let prime = 1;
  if (current === 1) { prime = 0; }
  let candidate = 2;
  while (candidate <= Math.trunc(current / candidate)) {
    if (current % candidate === 0) {
      prime = 0;
      candidate = current;
    }
    candidate++;
  }
  console.log(current);
  console.log(prime);
}`,
  python: `previous = 1
value = 1
index = 0
while index < 24:
    if index > 1:
        twice = index * 2
        a = twice + 1
        triple = index * 3
        b = triple - 3
        divisor = index + 2
        head = value // 10000
        earlier = previous // 10000
        first = head * a
        second = earlier * b
        top = first + second
        carry = top % divisor
        leading = top // divisor
        shift = carry * 10000
        tail = value % 10000
        end = previous % 10000
        left = tail * a
        right = end * b
        sum = left + right
        bottom = shift + sum
        trailing = bottom // divisor
        upper = leading * 10000
        previous = value
        value = upper + trailing
    print(value)
    flag = 0
    if value > 1:
        flag = 1
    d = 2
    square = 4
    while square <= value:
        remainder = value % d
        if remainder == 0:
            flag = 0
        d = d + 1
        square = d * d
        if flag == 0:
            square = value + 1
    print(flag)
    index = index + 1`,
};
