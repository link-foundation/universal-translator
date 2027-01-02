// Traverse the positive range of an unsigned byte. Every portable reader
// has integers large enough to implement this counter, including the carry.
export const byteSequence = {
  pageid: 6688,
  revision: 420839,
  expected: Array.from({ length: 255 }, (_, i) => i + 1),
  js: `function sequence(bits) {
  let limit = 1;
  for (let bit = 0; bit < bits; bit++) {
    limit *= 2;
  }
  for (let n = 1; n < limit; n++) {
    console.log(n);
  }
}
sequence(8);`,
  python: `counter = 1
while counter > 0:
    print(counter)
    counter = counter + 1
    counter = counter % 256`,
};
