import { lookup, select } from './packed.mjs';
// Noninteractive input. A validity flag distinguishes a malformed
// reading from the valid value zero.
const stream = [10, -6, 0, 2, 99999, 17, 99999, -7, 'bad', 3, 99999];
const samples = stream.map((n) => (Number.isInteger(n) ? n : 0));
export const rainfallMean = {
  pageid: 18107,
  revision: 417632,
  expected: [6, 4, 0, 0, -4, 2],
  js: `for (let run = 0; run < 3; run++) {
 let index = 0;
 let limit = 6;
 if (run === 1) {
  index = 6;
  limit = 7;
 }
 if (run === 2) {
  index = 7;
  limit = 11;
 }
 let count = 0;
 let total = 0;
 while (index < limit) {
  let packed = 0;
  ${select('index', samples).replaceAll('= -', '= 0 - ')}
  if (packed === 99999) { index = limit; }
  if (index < limit) {
   if (index !== 8) {
    total += packed;
    count++;
   }
  }
  index++;
 }
 console.log(total);
 console.log(count);
}`,
  python: `total = 0
count = 0
index = 0
while index < 11:
    packed = 0
    ${lookup('index', samples).replaceAll('= -', '= 0 - ').replaceAll('\n', '\n    ')}
    if packed == 99999:
        print(total)
        print(count)
        total = 0
        count = 0
        if index < 6:
            index = index + 1
    if packed != 99999:
        if index != 8:
            total = total + packed
            count = count + 1
    index = index + 1`,
};
