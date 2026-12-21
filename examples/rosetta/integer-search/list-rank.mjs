// Read lists left to right, appending n-1 zero bits and then a one
// from the low end of the rank. Every nonzero code ends with a one.
let seed = 23;
const sample = () => {
  seed = (17 * seed + 9) % 97;
  return 1 + (seed % 5);
};
const values = Array.from({ length: sample() }, sample);
const word = values.map((n) => `${'0'.repeat(n - 1)}1`).join('');
const rank = Number.parseInt([...word].reverse().join(''), 2);
const digits = Number(values.join(''));
const small = Array.from({ length: 11 }, (_, n) => {
  if (n === 0) {
    return 0;
  }
  return Number(
    n
      .toString(2)
      .match(/10*/gu)
      .map((s) => s.length)
      .reverse()
      .join('')
  );
});
export const listRank = {
  pageid: 10153,
  revision: 417386,
  expected: [digits, rank, digits, ...small],
  js: `function convert(value, direction) {
 let result = 0;
 let remaining = value;
 if (direction === 0) {
  while (remaining > 0) {
   const length = remaining % 10;
   remaining = Math.trunc(remaining / 10);
   result = result * 2 + 1;
   for (let k = 1; k < length; k++) { result *= 2; }
  }
 }
 if (direction === 1) {
  let count = 1;
  while (remaining > 0) {
   if (remaining % 2 === 1) {
    result = result * 10 + count;
    count = 0;
   }
   count++;
   remaining = Math.trunc(remaining / 2);
  }
 }
 return result;
}
let seed = (17 * 23 + 9) % 97;
const size = 1 + seed % 5;
let value = 0;
for (let i = 0; i < size; i++) {
 seed = (17 * seed + 9) % 97;
 value = value * 10 + 1 + seed % 5;
}
console.log(value);
for (let step = 0; step < 13; step++) {
 let direction = 1;
 if (step === 0) { direction = 0; }
 if (step > 1) { value = step - 2; }
 const answer = convert(value, direction);
 console.log(answer);
 value = answer;
}`,
  python: `seed = 23
index = 0
size = 1
value = 0
rank = 0
place = 1
while index <= size:
    product = seed * 17
    total = product + 9
    seed = total % 97
    remainder = seed % 5
    count = remainder + 1
    if index == 0:
        size = count
    if index > 0:
        value = value * 10
        value = value + count
        while count > 1:
            place = place * 2
            count = count - 1
        rank = rank + place
        place = place * 2
    index = index + 1
print(value)
print(rank)
step = 0
while step < 12:
    code = step - 1
    if step == 0:
        code = rank
    answer = 0
    while code > 0:
        length = 1
        divisor = 2
        remainder = code % divisor
        while remainder == 0:
            length = length + 1
            divisor = divisor * 2
            remainder = code % divisor
        code = code // divisor
        answer = answer * 10
        answer = answer + length
    print(answer)
    step = step + 1`,
};
