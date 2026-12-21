// Row-major 5 x 4 x 3 x 2 cells, two bits each. Retain the origin
// and far corner while replacing the interior cell at (3,1,2,0).
const blocks = Array.from(
  { length: 8 },
  (_, i) => `block${String.fromCharCode(97 + i)}`
);
const read = blocks
  .map((name, i) => `if (block === ${i}) { word = ${name}; }`)
  .join('\n');
const write = blocks
  .map((name, i) => `if (block === ${i}) { ${name} = word; }`)
  .join('\n');
export const fourIndex = {
  pageid: 10486,
  revision: 417472,
  expected: [3, 2, 1, 3, 3, 1],
  js: `${blocks.map((name) => `let ${name} = 0;`).join('\n')}
for (let step = 0; step < 6; step++) {
 let a = 3;
 let b = 1;
 let c = 2;
 let d = 0;
 let value = 2;
 if (step % 4 === 0) {
  a = 0;
  b = 0;
  c = 0;
  value = 3;
 }
 if (step === 2) {
  a = 4;
  b = 3;
  d = 1;
  value = 1;
 }
 if (step === 5) {
  a = 4;
  b = 3;
  d = 1;
 }
 if (step === 3) { value = 3; }
 const offset = ((a * 4 + b) * 3 + c) * 2 + d;
 const block = Math.trunc(offset / 15);
 let word = 0;
 ${read}
 let place = 1;
 for (let k = 0; k < offset % 15; k++) { place *= 4; }
 if (step < 4) {
  const prior = Math.trunc(word / place) % 4;
  word += (value - prior) * place;
  ${write}
 }
  console.log(Math.trunc(word / place) % 4);
}`,
  python: `first = 0
lastpair = 0
step = 0
while step < 6:
    a = 3
    b = 1
    c = 2
    d = 0
    value = 2
    phase = step % 4
    if phase == 0:
        a = 0
        b = 0
        c = 0
        value = 3
    last = step % 3
    if last == 2:
        a = 4
        b = 3
        d = 1
        value = 1
    if step == 3:
        value = 3
    index = d * 3
    index = index + c
    index = index * 4
    index = index + b
    index = index * 5
    index = index + a
    if step < 4:
        key = index * 4
        item = key + value
        if step < 2:
            first = first * 512
            first = first + item
        if step > 1:
            lastpair = lastpair * 512
            lastpair = lastpair + item
    cell = 0
    count = 0
    while count < 2:
        pair = first
        if count == 1:
            pair = lastpair
        divisor = 512
        while divisor > 0:
            rest = pair // divisor
            item = rest % 512
            if item > 0:
                position = item // 4
                if position == index:
                    cell = item % 4
            divisor = divisor // 512
        count = count + 1
    print(cell)
    step = step + 1`,
};
