// An affine recurrence modulo 2^16. Two consecutive steps can be
// composed by squaring the multiplier and distributing the increment.
function draws(count) {
  let state = 17;
  return Array.from({ length: count }, () => {
    state = (state * 109 + 1021) % 65536;
    return state;
  });
}
const fountain = {
  pageid: 13856,
  revision: 417522,
  plot: { kind: 'fountain' },
  expected: draws(640)
    .filter((_, i) => i % 2 === 1)
    .map((v) => {
      const horizontal = (v % 101) - 50,
        vertical = (Math.floor(v / 101) % 51) + 100;
      return (horizontal + 50) * 1000000 + vertical * 1000 + (v % 997);
    }),
  js: `let state = 17;
for (let drop = 0; drop < 320; drop++) {
  for (let step = 0; step < 2; step++) {
    state = (state * 109 + 1021) % 65536;
  }
  let x = state % 101;
  let y = Math.floor(state / 101) % 51 + 100;
  let motion = (x * 1000 + y) * 1000 + state % 997;
  console.log(motion);
}`,
  python: `state = 17
drop = 0
while drop < 320:
    product = state * 11881
    total = product + 112310
    state = total % 65536
    row = state % 5151
    speed = row // 101
    y = speed + 100
    x = row % 101
    drift = x * 1000000
    lift = y * 1000
    pair = drift + lift
    delay = state % 997
    vector = pair + delay
    print(vector)
    drop = drop + 1`,
};

function routes() {
  const bins = Array(6).fill(0);
  return draws(12).map((v) => {
    const bits = v.toString(2).padStart(16, '0').slice(0, 5);
    const bin = bits.split('1').length - 1;
    return parseInt(bits, 2) * 1000 + bin * 100 + bins[bin]++;
  });
}
const galton = {
  pageid: 6959,
  revision: 419324,
  plot: { kind: 'galton' },
  expected: routes(),
  js: `let state = 17;
let heights = 0;
for (let ball = 0; ball < 12; ball++) {
  state = (state * 109 + 1021) % 65536;
  let route = Math.floor(state / 2048);
  let bits = route;
  let bin = 0;
  let power = 1;
  for (let pin = 0; pin < 5; pin++) {
    if (bits % 2 === 1) {
      bin = bin + 1;
      power = power * 16;
    }
    bits = Math.floor(bits / 2);
  }
  let level = Math.floor(heights / power) % 16;
  heights = heights + power;
  let path = route * 1000 + bin * 100 + level;
  console.log(path);
}`,
  python: `state = 17
ball = 0
while ball < 12:
    x = state * 109
    y = x + 1021
    state = y % 65536
    label = state // 2048
    bits = label
    slot = 0
    while bits > 0:
        low = bits % 2
        slot = slot + low
        bits = bits // 2
    prior = 17
    level = 0
    i = 0
    while i < ball:
        product = prior * 109
        total = product + 1021
        prior = total % 65536
        copy = prior
        bin = 0
        step = 0
        while step < 5:
            right = copy // 32768
            bin = bin + right
            twice = copy * 2
            copy = twice % 65536
            step = step + 1
        if bin == slot:
            level = level + 1
        i = i + 1
    head = label * 1000
    place = slot * 100
    pair = head + place
    path = pair + level
    print(path)
    ball = ball + 1`,
};

function radial(pageid, revision, kind, count) {
  return {
    pageid,
    revision,
    plot: { kind },
    expected: Array.from(
      { length: 60 * count },
      (_, i) => ((i % 60) * 6 + Math.floor(i / 60) * 72) % 360
    ),
    js: `for (let wheel = 0; wheel < ${count}; wheel++) {
  let angle = wheel * 72;
  for (let tick = 0; tick < 60; tick++) {
    console.log(angle);
    angle = (angle + 6) % 360;
  }
}`,
    python: `index = 0
while index < ${count * 60}:
    turn = index // 60
    bias = turn * 12
    offset = index + bias
    position = offset % 60
    angle = position * 6
    print(angle)
    index = index + 1`,
  };
}
export const dynamics = [
  galton,
  fountain,
  radial(20779, 419277, 'spinners', 5),
  radial(7370, 418589, 'seconds', 1),
];

export function fountainSvg(values) {
  const drops = values.map((value) => {
    const vx = Math.floor(value / 1000000) - 50;
    const vy = Math.floor(value / 1000) % 1000;
    if (Math.abs(vx) > 50 || vy < 100 || vy > 150) {
      throw new Error('Invalid velocity');
    }
    const flight = vy / 50;
    const dx = vx * flight;
    // y(t) = -vy*t + 50*t*t, with t normalized by the SVG duration.
    return `<circle r="1.85" fill="hsl(${185 + vy - 100},85%,70%)"><animateMotion path="M0 0 Q${dx / 2} ${(-vy * flight) / 2} ${dx} 0" calcMode="linear" dur="${flight}s" begin="-${((value % 1000) * flight) / 1000}s" repeatCount="indefinite"/></circle>`;
  });
  return {
    box: '-165 -130 330 155',
    body: `<rect x="-165" y="-130" width="330" height="155" fill="#041731"/><ellipse rx="159" ry="12" fill="#105287"/>${drops.join('\n')}`,
  };
}

export function galtonSvg(values) {
  const pins = [];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      pins.push(
        `<circle r="4" cx="${(2 * i - row) * 24}" cy="${row * 44 + 11}"/>`
      );
    }
  }
  const bins = Array(6).fill(0);
  const balls = values.map((value, i) => {
    let x = 0;
    const path = ['M0 -38'];
    const bits = Math.floor(value / 1000);
    if (bits < 0 || bits > 31) {
      throw new Error('Invalid deflection');
    }
    for (let row = 0; row < 5; row++) {
      const y = row * 44;
      const delta = (bits >> row) & 1 ? 24 : -24;
      path.push(
        `L${x} ${y} Q${x + delta / 2} ${y - 6} ${x + delta / 2} ${y + 11}`
      );
      x += delta;
    }
    const slot = Math.floor(value / 100) % 10,
      level = value % 100;
    if (x !== 48 * slot - 120 || bins[slot]++ !== level) {
      throw new Error('Inconsistent bin');
    }
    path.push(`L${x} 220 V${325 - 14 * level}`);
    return `<circle r="7" visibility="hidden" fill="#e38020"><set attributeName="visibility" to="visible" begin="${i}s" fill="freeze"/><animateMotion path="${path.join(' ')}" begin="${i}s" dur="1s" fill="freeze"/></circle>`;
  });
  const walls = Array.from(
    { length: 7 },
    (_, i) => `M${48 * i - 144} 218 V333`
  );
  return {
    box: '-168 -54 336 406',
    body: `<g fill="#184d74">${pins.join('')}</g><path stroke="#184d74" stroke-width="2" d="M-144 333 H144 ${walls.join(' ')}"/>${balls.join('\n')}`,
  };
}

export function radialSvg(values) {
  if (values.some((v) => v < 0 || v >= 360)) {
    throw new Error('Invalid hand angle');
  }
  if (values.length === 60) {
    const ticks = values.map(
      (v, i) =>
        `<path transform="rotate(${v})" d="M0 -96 V${i % 5 === 0 ? -85 : -92}"/>`
    );
    return {
      box: '-105 -105 210 210',
      body: `<g stroke="#184d74" stroke-width="2">${ticks.join('')}</g>
<path id="second" d="M0 10 V-81" stroke="#dc4d25" stroke-width="3"/><circle r="5" fill="#184d74"/>
<script>
const dial = [${values.join(',')}];
function update() {
 const now = Date.now();
 const angle = dial[Math.floor(now / 1000) % 60];
 document.getElementById('second').setAttribute('transform', 'rotate(' + angle + ')');
 setTimeout(update, 1000 - now % 1000);
}
update();
</script>`,
    };
  }
  const hands = [
    [0, 0],
    [0, -105],
    [105, 0],
    [0, 105],
    [-105, 0],
  ].map(([x, y], index) => {
    const frames = values.slice(60 * index, 60 * index + 60);
    return `<g transform="translate(${x} ${y})"><circle r="48" stroke="#94b8c2" fill="none"/><path d="M0 0 V-45" stroke="${index ? '#184d74' : '#dc4d25'}" stroke-width="4" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="${frames.join(';')}" calcMode="discrete" dur="0.5s" repeatCount="indefinite"/></path></g>`;
  });
  return { box: '-160 -160 320 320', body: hands.join('\n') };
}
