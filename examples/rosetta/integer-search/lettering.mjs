import { lookup, select, pack } from './packed.mjs';

const samples = [4005, 8017, 326205, 886205, 3199999];
const mayan = {
  pageid: 12200,
  revision: 415933,
  plot: { kind: 'mayan' },
  expected: samples.flatMap((n) => [
    n,
    ...Array.from(n.toString(20), (c) => parseInt(c, 20)),
  ]),
  js: `for (let row = 0; row < ${samples.length}; row++) {
  let packed = 0;
  ${select('row', samples)}
  console.log(packed);
  let power = 1;
  while (power * 20 <= packed) {
    power = power * 20;
  }
  while (power > 0) {
    let glyph = Math.floor(packed / power);
    console.log(glyph);
    packed = packed % power;
    power = Math.floor(power / 20);
  }
}`,
  python: `row = 0
while row < ${samples.length}:
    packed = 0
    ${lookup('row', samples).replaceAll('\n', '\n    ')}
    print(packed)
    stack = 1
    while packed > 0:
        digit = packed % 20
        shift = stack * 20
        stack = shift + digit
        packed = packed // 20
    while stack > 1:
        glyph = stack % 20
        print(glyph)
        stack = stack // 20
    row = row + 1`,
};

const digits = [0, 1, 20, 300, 4000, 5555, 6789, 9876];
const masks = [0, 1, 2, 4, 8, 9, 16, 17, 18, 19];
const cistercian = {
  pageid: 13236,
  revision: 419304,
  plot: { kind: 'cistercian' },
  expected: digits.flatMap((n) => [
    n,
    ...Array.from(
      String(n).padStart(4, '0'),
      (v) => masks[Number(v)]
    ).reverse(),
  ]),
  js: `for (let row = 0; row < ${digits.length}; row++) {
  let packed = 0;
  ${select('row', digits)}
  console.log(packed);
  for (let side = 0; side < 4; side++) {
    let digit = packed % 10;
    let strokes = 1;
    if (digit === 0) {
      strokes = 0;
    }
    for (let bit = 1; bit < digit; bit++) {
      if (bit < 5) {
        strokes = strokes * 2;
      }
    }
    if (digit === 5) {
      strokes = 9;
    }
    if (digit > 5) {
      strokes = digit + 10;
    }
    console.log(strokes);
    packed = Math.floor(packed / 10);
  }
}`,
  python: `row = 0
while row < ${digits.length}:
    packed = 0
    ${lookup('row', digits).replaceAll('\n', '\n    ')}
    print(packed)
    power = 1
    while power < 10000:
        value = packed // power
        digit = value % 10
        table = ${pack(masks.slice(0, 5), 32)}
        if digit > 4:
            table = ${pack(masks.slice(5), 32)}
        skip = digit % 5
        while skip > 0:
            table = table // 32
            skip = skip - 1
        mask = table % 32
        print(mask)
        power = power * 10
    row = row + 1`,
};

const message = 'Hello World! ';
const alphabet = [...new Set(message)];
const codes = Array.from(message, (c) => alphabet.indexOf(c));
const high = Number(codes.slice(0, 6).join(''));
const low = Number(codes.slice(6).join(''));
const ticker = {
  pageid: 2245,
  revision: 420345,
  plot: { kind: 'ticker' },
  expected: codes.flatMap((_, i) => {
    const frame = codes.slice(-i).concat(codes.slice(0, -i));
    return [
      Number(frame.slice(0, 6).join('')),
      Number(frame.slice(6).join('')),
      (i + 1) % 13,
      (i + 12) % 13,
    ];
  }),
  js: `let left = ${high};
let right = ${low};
for (let frame = 0; frame < 13; frame++) {
  let forward = (frame + 1) % 13;
  let backward = (frame + 12) % 13;
  console.log(left);
  console.log(right);
  console.log(forward);
  console.log(backward);
  let tail = right % 10;
  right = Math.floor(right / 10) + left % 10 * 1000000;
  left = Math.floor(left / 10) + tail * 100000;
}`,
  python: `frame = 0
while frame < 13:
    column = 0
    word = 0
    while column < 13:
        delta = column + 13
        index = delta - frame
        pos = index % 13
        packed = 0
        ${lookup('pos', codes).replaceAll('\n', '\n        ')}
        start = word * 10
        word = start + packed
        if column == 5:
            print(word)
            word = 0
        column = column + 1
    print(word)
    forward = frame + 1
    if forward == 13:
        forward = 0
    reverse = frame - 1
    if reverse < 0:
        reverse = 12
    print(forward)
    print(reverse)
    frame = frame + 1`,
};
export const lettering = [ticker, mayan, cistercian];

export function tickerSvg(values) {
  const states = [];
  for (let i = 0; i < values.length; i += 4) {
    const [left, right, next, previous] = values.slice(i, i + 4);
    const code = String(left).padStart(6, '0') + String(right).padStart(7, '0');
    if (
      code.length !== 13 ||
      /[^0-8]/u.test(code) ||
      next < 0 ||
      next >= 13 ||
      previous < 0 ||
      previous >= 13
    ) {
      throw new Error('Invalid text state');
    }
    states.push([
      Array.from(code, (c) => alphabet[Number(c)]).join(''),
      next,
      previous,
    ]);
  }
  return {
    box: '0 0 320 60',
    body: `<text id="ticker" x="10" y="40" cursor="pointer" xml:space="preserve" font-size="36" font-family="monospace" fill="#184d74">${states[0][0]}</text>
<script>
const frames = ${JSON.stringify(states)};
const label = document.getElementById('ticker');
let frame = 0;
let direction = 1;
label.addEventListener('click', () => { direction = 3 - direction; });
setInterval(() => {
  frame = frames[frame][direction];
  label.textContent = frames[frame][0];
}, 300);
</script>`,
  };
}

function cartouche(digit) {
  const bars = Math.floor(digit / 5);
  const dots = digit % 5;
  const marks = Array.from(
    { length: bars },
    (_, i) => `<rect x="7" y="${49 - i * 11}" width="46" height="6"/>`
  );
  for (let i = 0; i < dots; i++) {
    marks.push(
      `<circle r="4" cx="${30 + 12 * (i - (dots - 1) / 2)}" cy="${51 - 11 * bars}"/>`
    );
  }
  if (digit === 0) {
    marks.push(
      '<path d="M12 32 a18 12 0 1 0 36 0 a18 12 0 1 0 -36 0 H48" fill="none" stroke="#184d74" stroke-width="4"/>'
    );
  }
  return `<rect width="60" height="64" fill="none" stroke="#184d74"/>${marks.join('')}`;
}

export function mayanSvg(values) {
  let index = 0;
  const rows = samples.map((n, i) => {
    if (values[index++] !== n) {
      throw new Error('Invalid Mayan label');
    }
    const marks = Array.from(n.toString(20), (_, j) => {
      const digit = values[index++];
      if (digit < 0 || digit > 19) {
        throw new Error('Invalid Mayan digit');
      }
      return `<g transform="translate(${110 + 60 * j})">${cartouche(digit)}</g>`;
    });
    return `<g transform="translate(0 ${i * 80})"><text y="40" font-size="24">${n}</text>${marks.join('')}</g>`;
  });
  return {
    box: '-8 -8 426 400',
    body: `<g fill="#184d74">${rows.join('\n')}</g>`,
  };
}

export function cistercianSvg(values) {
  const paths = [
    'M0 -48 H28',
    'M0 -20 H28',
    'M0 -48 L28 -20',
    'M0 -20 L28 -48',
    'M28 -48 V-20',
  ];
  const rows = digits.map((_, i) => {
    const marks = values.slice(i * 5 + 1, i * 5 + 5).map((mask, j) => {
      if (!masks.includes(mask)) {
        throw new Error('Invalid Cistercian stroke mask');
      }
      const path = paths.filter((_, k) => mask & (1 << k)).join(' ');
      return path
        ? `<path transform="scale(${j % 2 ? -1 : 1} ${j < 2 ? 1 : -1})" d="${path}"/>`
        : '';
    });
    return `<g transform="translate(${(i % 4) * 100} ${Math.floor(i / 4) * 162})"><text y="80" text-anchor="middle" font-size="22" fill="#184d74">${values[i * 5]}</text><g stroke="#184d74" stroke-width="4" stroke-linecap="round"><path d="M0 -48 V48"/>${marks.join('')}</g></g>`;
  });
  return { box: '-50 -58 400 320', body: rows.join('\n') };
}
