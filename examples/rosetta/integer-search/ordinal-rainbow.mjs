import { endrow, input, rows } from './text-rows.mjs';
import { pack } from './packed.mjs';

const range = (start, length) => Array.from({ length }, (_, i) => i + start);
const ordinals = [...range(0, 26), ...range(250, 16), ...range(1000, 26)];
const rules = new Intl.PluralRules('en', { type: 'ordinal' });
const endings = { one: 'st', two: 'nd', few: 'rd', other: 'th' };

export const ordinal = {
  pageid: 10011,
  revision: 419086,
  expected: rows(...ordinals.map((n) => `${n}'${endings[rules.select(n)]}`)),
  js: `function suffix(number) {
  let first = 116;
  let last = 104;
  if (Math.trunc(number / 10) % 10 !== 1) {
    let units = number % 10;
    if (units === 1) {
      first = 115;
      last = 116;
    }
    if (units === 2) {
      first = 110;
      last = 100;
    }
    if (units === 3) {
      first = 114;
      last = 100;
    }
  }
  return first * 128 + last;
}
let value = 0;
while (value <= 1025) {
  let scale = 1;
  while (scale * 10 <= value) {
    scale *= 10;
  }
  while (scale > 0) {
    console.log(48 + Math.trunc(value / scale) % 10);
    scale = Math.trunc(scale / 10);
  }
  console.log(39);
  let ending = suffix(value);
  console.log(Math.trunc(ending / 128));
  console.log(ending % 128);
  console.log(${endrow});
  value++;
  if (value === 26) {
    value = 250;
  }
  if (value === 266) {
    value = 1000;
  }
}`,
  python: `marker = ${endrow}
quote = 39
index = 0
while index < 68:
    value = index
    if index > 25:
        value = index + 224
    if index > 41:
        value = index + 958
    digits = 1
    rest = value
    while rest > 9:
        unit = rest % 10
        digits = digits * 10
        digits = digits + unit
        rest = rest // 10
    code = rest + 48
    print(code)
    while digits > 1:
        unit = digits % 10
        code = unit + 48
        print(code)
        digits = digits // 10
    print(quote)
    unit = value % 10
    pair = value % 100
    if pair > 10:
        if pair <= 13:
            unit = 0
    leading = 116
    trailing = 104
    if unit == 1:
        leading = 115
        trailing = 116
    if unit == 2:
        leading = 110
        trailing = 100
    if unit == 3:
        leading = 114
        trailing = 100
    print(leading)
    print(trailing)
    print(marker)
    index = index + 1`,
};

const word = input('RAINBOW');
// Coordinates of red, orange, yellow, green, blue, indigo and violet
// in the xterm palette's 6 × 6 × 6 cube.
const red = pack([5, 5, 5, 0, 0, 1, 2], 6);
const green = pack([0, 2, 5, 5, 0, 0, 0], 6);
const blue = pack([0, 0, 0, 0, 5, 2, 5], 6);

export const rainbow = {
  pageid: 18902,
  revision: 420757,
  expected: rows(
    `${[196, 208, 226, 46, 21, 54, 93]
      .map((color, i) => `\u001b[38;5;${color}m${'RAINBOW'[i]}`)
      .join('')}\u001b[0m`
  ),
  js: `let red = ${red};
let green = ${green};
let blue = ${blue};
for (let pos = 0; pos < 7; pos++) {
  let color = 16 + red % 6 * 36 + green % 6 * 6 + blue % 6;
  red = Math.trunc(red / 6);
  green = Math.trunc(green / 6);
  blue = Math.trunc(blue / 6);
  console.log(27);
  console.log(91);
  console.log(51);
  console.log(56);
  console.log(59);
  console.log(53);
  console.log(59);
  if (color >= 100) {
    console.log(48 + Math.trunc(color / 100));
  }
  console.log(48 + Math.trunc(color / 10) % 10);
  console.log(48 + color % 10);
  console.log(109);
${word.js(1)}
  console.log(packed);
}
console.log(27);
console.log(91);
console.log(48);
console.log(109);
console.log(${endrow});`,
  python: `first = ${pack([196, 208, 226], 256)}
second = ${pack([46, 21, 54, 93], 256)}
escape = 27
bracket = 91
three = 51
eight = 56
separator = 59
five = 53
suffix = 109
zero = 48
pos = 0
while pos < 7:
    if pos == 3:
        first = second
    color = first % 256
    first = first // 256
    print(escape)
    print(bracket)
    print(three)
    print(eight)
    print(separator)
    print(five)
    print(separator)
    scale = 1
    while scale <= color:
        scale = scale * 10
    while scale > 1:
        scale = scale // 10
        digit = color // scale
        code = digit + 48
        print(code)
        color = color % scale
    print(suffix)
${word.py(1)}
    print(packed)
    pos = pos + 1
print(escape)
print(bracket)
print(zero)
print(suffix)
marker = ${endrow}
print(marker)`,
};
