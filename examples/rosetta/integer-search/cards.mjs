// Same seeded stream across the two tasks. Generate both program
// fragments and an array-based oracle for sampling without replacement.
function sampler(seed) {
  let state = seed;
  return (size) => {
    state = (state * 25173 + 13849) % 65536;
    return Math.floor((state * size) / 65536);
  };
}
function draw(size, indent = 2, name = 'pick') {
  return `state = (state * 25173 + 13849) % 65536;
${' '.repeat(indent)}let ${name} = Math.trunc(state * (${size}) / 65536);`;
}
function sample(size, indent = 4) {
  return [
    `product = state * 25173`,
    `shift = product + 13849`,
    `state = shift % 65536`,
    `scaled = state * ${size}`,
    `pick = scaled // 65536`,
  ].join(`\n${' '.repeat(indent)}`);
}
const makeDeck = () =>
  Array.from(
    { length: 52 },
    (_, i) => ((i % 13) + 1) * 10 + Math.floor(i / 13) + 1
  );
function shuffle(deck, random) {
  const output = [];
  while (deck.length) {
    output.push(...deck.splice(random(deck.length), 1));
  }
  return output;
}
function deal(deck, count) {
  return deck.splice(0, count);
}
const contents = (deck) => [deck.length, ...deck];

export function playingCards(seed, hand) {
  if (!Number.isInteger(hand) || hand < 1 || hand > 51) {
    throw new Error('Specify a nonempty proper hand');
  }
  const deck = shuffle(makeDeck(), sampler(seed));
  const dealt = deal(deck, hand);
  return {
    pageid: 1188,
    revision: 420149,
    expected: [...contents(dealt), ...contents(deck)],
    js: `let state = ${seed};
let lower = 67108863;
let upper = 67108863;
let hand = ${hand};
console.log(hand);
for (let remaining = 52; remaining > 0; remaining--) {
  if (remaining === 52 - hand) { console.log(remaining); }
  ${draw('remaining')}
  let index = 0;
  let unit = 1;
  let mask = lower;
  while (pick >= 0) {
    if (index === 26) {
      mask = upper;
      unit = 1;
    }
    if (mask % 2 === 1) { pick--; }
    if (pick >= 0) {
      index++;
      unit *= 2;
      mask = Math.trunc(mask / 2);
    }
  }
  if (index < 26) { lower -= unit; }
  if (index >= 26) { upper -= unit; }
  let suit = Math.trunc(index / 13) + 1;
  let rank = index % 13 + 1;
  console.log(rank * 10 + suit);
}`,
    python: `state = ${seed}
first = 0
second = 0
left = 52
hand = ${hand}
print(hand)
while left > 0:
    rest = 52 - hand
    if left == rest:
        print(rest)
    ${sample('left')}
    offset = left - pick
    index = 51
    place = 33554432
    while offset > 0:
        used = second
        if index < 26:
            used = first
        bit = used // place
        taken = bit % 2
        if taken == 0:
            offset = offset - 1
        if offset > 0:
            index = index - 1
            place = place // 2
            if index == 25:
                place = 33554432
    if index < 26:
        first = first + place
    if index > 25:
        second = second + place
    suit = index // 13
    rank = index % 13
    pip = rank * 10
    base = pip + 11
    card = base + suit
    print(card)
    left = left - 1`,
  };
}

function exchange(seed) {
  const random = sampler(seed);
  const deck = shuffle(makeDeck(), random);
  const red = (card) => card % 10 <= 2;
  const a = [],
    b = [];
  while (deck.length) {
    const [top, hidden] = deal(deck, 2);
    (red(top) ? a : b).push(hidden);
  }
  // Rank the sample space by color. Draw indices still depend only on size.
  for (const pile of [a, b]) {
    pile.sort((x, y) => Number(red(y)) - Number(red(x)));
  }
  const limit = Math.min(a.length, b.length);
  const count = limit ? 1 + random(limit) : 0;
  const take = (pile) => pile.splice(random(pile.length), 1)[0];
  const x = [],
    y = [];
  for (let i = 0; i < count; i++) {
    x.push(take(a));
    y.push(take(b));
  }
  a.push(...y);
  b.push(...x);
  return [
    a.length,
    b.length,
    count,
    a.filter(red).length,
    b.filter((c) => !red(c)).length,
  ];
}

export function pairedCards(seed) {
  return {
    pageid: 12061,
    revision: 417458,
    expected: exchange(seed),
    js: `let state = ${seed};
let red = 26;
let held = 0;
let a = 0;
let b = 0;
let warm = 0;
let cool = 0;
for (let n = 52; n > 0; n--) {
  ${draw('n')}
  let colour = 0;
  if (pick < red) {
    colour = 1;
    red--;
  }
  if (n % 2 === 0) { held = colour; }
  if (n % 2 === 1) {
    if (held === 1) {
      a++;
      warm += colour;
    }
    if (held === 0) {
      b++;
      cool += colour;
    }
  }
}
let limit = a;
if (b < limit) { limit = b; }
${draw('limit', 0, 'finaldraw')}
let count = finaldraw + 1;
if (limit === 0) { count = 0; }
let outgoing = 0;
let incoming = 0;
for (let i = 0; i < count; i++) {
  state = (state * 25173 + 13849) % 65536;
  let one = Math.trunc(state * (a - i) / 65536);
  if (one < warm) {
    outgoing++;
    warm--;
  }
  state = (state * 25173 + 13849) % 65536;
  let two = Math.trunc(state * (b - i) / 65536);
  if (two < cool) {
    incoming++;
    cool--;
  }
}
console.log(a);
console.log(b);
console.log(count);
console.log(warm + incoming);
console.log(b - cool - outgoing);`,
    python: `state = ${seed}
black = 26
n = 52
left = 0
right = 0
dark = 0
light = 0
held = 0
while n > 0:
    ${sample('n')}
    rank = n - pick
    colour = 0
    if rank <= black:
        colour = 1
        black = black - 1
    parity = n % 2
    if parity == 0:
        held = colour
    if parity == 1:
        if held == 0:
            left = left + 1
            dark = dark + colour
        if held == 1:
            right = right + 1
            light = light + colour
    n = n - 1
limit = left
if right < left:
    limit = right
${sample('limit', 0)}
count = pick + 1
if limit == 0:
    count = 0
i = 0
received = 0
sent = 0
while i < count:
    size = left - i
    ${sample('size')}
    rank = size - pick
    if rank <= dark:
        dark = dark - 1
        sent = sent + 1
    size = right - i
    ${sample('size')}
    rank = size - pick
    if rank <= light:
        light = light - 1
        received = received + 1
    i = i + 1
result = light + sent
sum = dark + received
total = left - sum
print(left)
print(right)
print(count)
print(total)
print(result)`,
  };
}
export const cards = [playingCards(123, 5), pairedCards(123)];
