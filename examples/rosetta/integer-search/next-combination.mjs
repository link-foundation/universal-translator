// Gosper's c is the least set bit and r = n + c. The XOR of r
// and n is exactly the consecutive run from c through the carry bit.
const seeds = [1, 3, 7, 15];
const expected = seeds.flatMap((n) => {
  let value = n;
  return Array.from({ length: 10 }, () => {
    const c = value & -value;
    const r = value + c;
    value = r + Math.floor((r ^ value) / (4 * c));
    return value;
  });
});
export const nextCombination = {
  pageid: 21222,
  revision: 420076,
  expected,
  js: `function next(value) {
 let c = 1;
 let quotient = value;
 while (quotient % 2 === 0) {
  quotient = Math.trunc(quotient / 2);
  c *= 2;
 }
 const r = value + c;
 let mask = c;
 let carry = c;
 while (quotient % 2 === 1) {
  carry *= 2;
  mask += carry;
  quotient = Math.trunc(quotient / 2);
 }
 return r + Math.trunc(mask / (4 * c));
}
let start = 1;
for (let weight = 1; weight <= 4; weight++) {
 let current = start;
 for (let step = 0; step < 10; step++) {
  current = next(current);
  console.log(current);
 }
 start = start * 2 + 1;
}`,
  python: `weight = 1
start = 1
while weight <= 4:
    current = start
    count = 0
    while count < 10:
        current = current + 1
        n = current
        bits = 0
        while n > 0:
            bit = n % 2
            bits = bits + bit
            n = n // 2
        if bits == weight:
            print(current)
            count = count + 1
    start = start * 2
    start = start + 1
    weight = weight + 1`,
};
