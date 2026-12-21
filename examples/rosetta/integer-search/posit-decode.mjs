// Gustafson's 16-bit example has a positive sign and a negative regime.
const code = 0b0000110111011101;
export const positDecode = {
  pageid: 20026,
  revision: 420873,
  expected: [477, 134217728],
  js: `let bits = ${code};
let place = 16384;
let scale = 1;
while (bits < place) {
 scale *= 256;
 place = Math.trunc(place / 2);
}
bits = bits - place;
place = Math.trunc(place / 8);
const exponent = Math.trunc(bits / place);
for (let i = 0; i < exponent; i++) { scale = Math.trunc(scale / 2); }
const numerator = place + bits % place;
console.log(numerator);
console.log(scale * place);`,
  python: `bits = ${code}
regime = 0
while bits < 16384:
    regime = regime + 1
    bits = bits * 2
tail = bits - 16384
exponent = tail // 2048
fraction = tail % 2048
num = fraction + 2048
den = 2048
shift = regime * 8
shift = shift - exponent
while shift > 0:
    bit = num % 2
    if bit == 0:
        num = num // 2
    if bit != 0:
        den = den * 2
    shift = shift - 1
print(num)
print(den)`,
};
