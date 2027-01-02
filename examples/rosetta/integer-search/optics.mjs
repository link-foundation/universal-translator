import { chunks, lookup, select } from './packed.mjs';
import { endrow, rows } from './text-rows.mjs';

// Reference apparatus in radians. Use a reproducible draw in (0, 1]
// for every setting and detector, including deterministic channels.
function simulate() {
  let state = 42;
  function draw() {
    state = (state * 16807) % 65537;
    return state / 65536;
  }
  function detect(angle) {
    return [Math.cos(angle), Math.sin(angle)].map((a) =>
      Number(draw() <= a * a)
    );
  }
  return Array.from({ length: 1000 }, () => {
    const [s, l, r] = Array.from({ length: 3 }, () => Number(draw() <= 0.5));
    return [
      s,
      l,
      r,
      ...detect(((s * 2 - l) * Math.PI) / 4),
      ...detect((((1 - s) * 4 - 1 - 2 * r) * Math.PI) / 8),
    ];
  });
}

const records = simulate();
export const optics = {
  pageid: 18692,
  revision: 420941,
  expected: rows('1000', ...records.map((record) => record.join(' '))),
  // The squared cosine thresholds are 1, 0, 1/2 and (2 ± sqrt(2))/4.
  js: `function setting(state) {
  let bit = 0;
  if (state <= 32768) {
    bit = 1;
  }
  return bit;
}
let state = 42;
let count = 1000;
let scale = 1000;
while (scale > 0) {
  console.log(48 + Math.trunc(count / scale) % 10);
  scale = Math.trunc(scale / 10);
}
console.log(${endrow});
for (let pulse = 0; pulse < count; pulse++) {
  state = state * 16807 % 65537;
  let source = setting(state);
  state = state * 16807 % 65537;
  let left = setting(state);
  state = state * 16807 % 65537;
  let right = setting(state);
  console.log(48 + source);
  console.log(32);
  console.log(48 + left);
  console.log(32);
  console.log(48 + right);
  for (let side = 0; side < 2; side++) {
    let threshold = 32768;
    let complement = 32768;
    if (side === 0 && left === 0) {
      threshold = (1 - source) * 65536;
      complement = source * 65536;
    }
    if (side === 1) {
      threshold = 9597;
      complement = 55938;
      if (source !== right) {
        threshold = 55938;
        complement = 9597;
      }
    }
    for (let channel = 0; channel < 2; channel++) {
      state = state * 16807 % 65537;
      let detected = 0;
      if (state <= threshold) {
        detected = 1;
      }
      console.log(32);
      console.log(48 + detected);
      threshold = complement;
    }
  }
  console.log(${endrow});
}`,
  // Run one draw per field. Compare the right side to the exact
  // irrational boundary by squaring its centered integer displacement.
  python: `count = 1000
state = 42
marker = ${endrow}
space = 32
scale = 1000
while scale > 0:
    quotient = count // scale
    digit = quotient % 10
    code = digit + 48
    print(code)
    scale = scale // 10
print(marker)
source = 0
left = 0
right = 0
while count > 0:
    field = 0
    while field < 7:
        product = state * 16807
        state = product % 65537
        bit = 0
        if state <= 32768:
            bit = 1
        if field == 0:
            source = bit
        if field == 1:
            left = bit
        if field == 2:
            right = bit
        if field > 2:
            if field < 5:
                if left == 0:
                    bit = source
                    if field == 3:
                        bit = 1 - source
            if field > 4:
                low = 0
                if right == source:
                    low = 1
                if field == 6:
                    low = 1 - low
                delta = state - 32768
                square = delta * delta
                if low == 1:
                    if square <= 536870912:
                        bit = 0
                if low == 0:
                    if square <= 536870912:
                        bit = 1
        if field > 0:
            print(space)
        code = bit + 48
        print(code)
        field = field + 1
    print(marker)
    count = count - 1`,
};

// Lossless frequency encoding of unordered records. The JavaScript
// source reads all 128 patterns. In the Python source, at left angle
// zero the source fixes both left detections, leaving only 80 patterns.
const frequency = Array(128).fill(0);
for (const [s, l, r, ...bits] of records) {
  const key = [l, r, s, ...bits].reduce((n, b) => n * 2 + b, 0);
  frequency[key]++;
}
const compact = frequency.filter((_, key) => {
  const signals = Math.trunc(key / 4) % 8;
  return key >= 64 || signals === 2 || signals === 5;
});

export const opticalAnalysis = {
  pageid: 18691,
  revision: 420940,
  // Four kappas, pulse count, CHSH, theory, difference, violation.
  // All quantities except count are in thousandths.
  expected: [-715, 686, 768, 664, 1000, 2833, 2828, 5, 833],
  js: `function root(value) {
  let low = 0;
  let high = 32768;
  while (low + 1 < high) {
    let middle = Math.trunc((low + high) / 2);
    if (middle * middle <= value) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return low;
}
let contrast = 0;
let count = 0;
for (let group = 0; group < 4; group++) {
  let n = 0;
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  for (let pattern = 0; pattern < 32; pattern++) {
    let slot = group * 8 + Math.trunc(pattern / 4);
    let packed = 0;
${select('slot', chunks(frequency, 4, 128)).replace(/^/gmu, '    ')}
    for (let i = 0; i < pattern % 4; i++) {
      packed = Math.trunc(packed / 128);
    }
    let weight = packed % 128;
    n += weight;
    let left = Math.trunc(pattern / 4) % 4;
    let right = pattern % 4;
    if (pattern < 16) {
      a += Math.trunc(left / 2) * weight;
      b += left % 2 * weight;
      c += Math.trunc(right / 2) * weight;
      d += right % 2 * weight;
    } else {
      b += Math.trunc(left / 2) * weight;
      a += left % 2 * weight;
      d += Math.trunc(right / 2) * weight;
      c += right % 2 * weight;
    }
  }
  count += n;
  let square = n * n;
  let dot = a * c + b * d;
  let cross = a * d + b * c;
  let term = dot - cross + 4 * root(a * b * c * d);
  let sign = 1;
  if (term < 0) {
    sign = 0 - 1;
    term = 0 - term;
  }
  let kappa = sign * Math.trunc((term * 2000 + square) / (2 * square));
  if (group === 0) {
    contrast = 0 - kappa;
  } else {
    contrast += kappa;
  }
  console.log(kappa);
}
console.log(count);
let theory = root(8000000);
console.log(contrast);
console.log(theory);
console.log(contrast - theory);
console.log(contrast - 2000);`,
  sqlTemporaries: [
    'dx',
    'xy',
    'xyz',
    'pair',
    'mixed',
    'scaled',
    'numerator',
    'magnitude',
    'increment',
    'increase',
    'addleft',
    'addright',
  ],
  python: `index = 0
group = 0
contrast = 0
packed = 0
size = 0
while group < 4:
    span = 4
    if group > 1:
        span = 16
    n = 0
    a = 0
    b = 0
    c = 0
    d = 0
    source = 0
    while source < 2:
        pattern = 0
        while pattern < span:
            cell = index % 4
            if cell == 0:
                slot = index // 4
${lookup('slot', chunks(compact, 4, 128)).replace(/^/gmu, '                ')}
            weight = packed % 128
            packed = packed // 128
            n = n + weight
            left = pattern // 4
            if group < 2:
                left = 2 - source
            right = pattern % 4
            channel = 0
            while channel < 2:
                first = left // 2
                second = right // 2
                if channel != source:
                    first = left % 2
                    second = right % 2
                if channel == 0:
                    increment = first * weight
                    a = a + increment
                    increase = second * weight
                    c = c + increase
                if channel == 1:
                    addleft = first * weight
                    b = b + addleft
                    addright = second * weight
                    d = d + addright
                channel = channel + 1
            index = index + 1
            pattern = pattern + 1
        source = source + 1
    size = size + n
    dy = c - d
    dx = a - b
    term = dx * dy
    xy = a * b
    xyz = xy * c
    product = xyz * d
    root = 32768
    trial = product // root
    while trial < root:
        pair = trial + root
        root = pair // 2
        trial = root
        if root > 0:
            trial = product // root
    mixed = root * 4
    term = term + mixed
    sign = 1
    if term < 0:
        term = 0 - term
        sign = 0 - 1
    square = n * n
    half = square // 2
    scaled = term * 1000
    numerator = scaled + half
    magnitude = numerator // square
    kappa = magnitude * sign
    print(kappa)
    if group == 0:
        kappa = 0 - kappa
    contrast = contrast + kappa
    group = group + 1
print(size)
print(contrast)
theory = 4000
trial = 8000000 // theory
while trial < theory:
    pair = trial + theory
    theory = pair // 2
    trial = 8000000 // theory
print(theory)
difference = contrast - theory
print(difference)
difference = contrast - 2000
print(difference)`,
};
