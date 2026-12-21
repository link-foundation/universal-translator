// Encoded columns hold up to five powers of two and their multiples.
// Split the second column after three entries to keep each word small.
export const divisionColumns = {
  pageid: 11710,
  revision: 420207,
  expected: [17, 2, 16, 0, 1, 0, 0, 12],
  js: `function divide(dividend, divisor) {
 let powers = 0;
 let first = 0;
 let second = 0;
 let power = 1;
 let multiple = divisor;
 let count = 0;
 while (multiple <= dividend) {
  powers = powers * 32 + power;
  if (count < 3) { first = first * 1000 + multiple; }
  if (count > 2) { second = second * 1000 + multiple; }
  power *= 2;
  multiple *= 2;
  count++;
 }
 let quotient = 0;
 let sum = 0;
 while (count > 0) {
  let amount = 0;
  if (count > 3) {
   amount = second % 1000;
   second = Math.trunc(second / 1000);
  }
  if (count < 4) {
   amount = first % 1000;
   first = Math.trunc(first / 1000);
  }
  if (sum + amount <= dividend) {
   sum += amount;
   quotient += powers % 32;
  }
  powers = Math.trunc(powers / 32);
  count = count - 1;
 }
 return quotient * 1000 + dividend - sum;
}
for (let sample = 0; sample < 4; sample++) {
 let value = 580;
 if (sample === 1) { value = 544; }
 if (sample === 2) { value = 34; }
 if (sample === 3) { value = 12; }
 const result = divide(value, 34);
 console.log(Math.trunc(result / 1000));
 console.log(result % 1000);
}`,
  python: `sample = 0
while sample < 4:
    left = 580
    if sample == 1:
        left = 544
    if sample == 2:
        left = 34
    if sample == 3:
        left = 12
    value = 34
    weight = 1
    while value <= left:
        value = value * 2
        weight = weight * 2
    answer = 0
    while weight > 1:
        value = value // 2
        weight = weight // 2
        if value <= left:
            left = left - value
            answer = answer + weight
    print(answer)
    print(left)
    sample = sample + 1`,
};
