// Start with a single live cell in a twelve-cell ring. Sample cell
// zero before each update and append its bit most significant first.
const bytes = [];
let row = Array.from({ length: 12 }, (_, i) => Number(i === 0));
for (let sample = 0; sample < 10; sample++) {
  let byte = 0;
  for (let bit = 0; bit < 8; bit++) {
    byte = byte * 2 + row[0];
    row = row.map(
      (value, i) => row[(i + 11) % 12] ^ (value | row[(i + 1) % 12])
    );
  }
  bytes.push(byte);
}
export const automatonBytes = {
  pageid: 10027,
  revision: 417265,
  expected: bytes,
  js: `const width = 12;
const rule = 30;
let state = 1;
let last = 1;
for (let index = 1; index < width; index++) {
  last *= 2;
}
for (let group = 0; group < 10; group++) {
  let octet = 0;
  for (let bit = 0; bit < 8; bit++) {
    octet = octet * 2 + state % 2;
    let left = Math.trunc(state / last);
    let source = state;
    let next = 0;
    let place = 1;
    for (let cell = 0; cell < width; cell++) {
      const current = source % 2;
      source = Math.trunc(source / 2);
      let right = source % 2;
      if (cell === width - 1) {
        right = state % 2;
      }
      const pattern = 4 * left + 2 * current + right;
      let table = rule;
      for (let k = 0; k < pattern; k++) {
        table = Math.trunc(table / 2);
      }
      next += (table % 2) * place;
      left = current;
      place *= 2;
    }
    state = next;
  }
  console.log(octet);
}`,
  // In the reverse layout cell zero occupies bit 11. Rule 30 sets
  // exactly the neighborhoods with codes 1 through 4.
  python: `state = 2048
generation = 0
byte = 0
while generation < 80:
    first = state // 2048
    byte = byte * 2
    byte = byte + first
    last = state % 2
    buffer = last * 4096
    buffer = buffer + state
    buffer = buffer * 2
    buffer = buffer + first
    power = 2048
    result = 0
    while power > 0:
        pattern = buffer // power
        code = pattern % 8
        result = result * 2
        if code > 0:
            if code < 5:
                result = result + 1
        power = power // 2
    state = result
    generation = generation + 1
    remainder = generation % 8
    if remainder == 0:
        print(byte)
        byte = 0`,
};
