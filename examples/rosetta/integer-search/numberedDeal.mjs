// Reference: literal swap-and-pop on a rank-major deck. Consumers use
// 10 * rank + suit (clubs, diamonds, hearts, spades numbered 1 to 4).
function shuffled(deal) {
  const deck = Array.from(
    { length: 52 },
    (_, i) => (Math.floor(i / 4) + 1) * 10 + (i % 4) + 1
  );
  const result = [];
  let state = deal;
  while (deck.length) {
    state = (state * 214013 + 2531011) % 2147483648;
    const position = Math.floor(state / 65536) % deck.length;
    result.push(deck[position]);
    const last = deck.pop();
    if (position < deck.length) {
      deck[position] = last;
    }
  }
  return result;
}

export function dealNumber(deal) {
  if (!Number.isInteger(deal) || deal < 1 || deal > 1000000) {
    throw new Error('Expected deal 1 through 1000000');
  }
  return {
    pageid: 7827,
    revision: 419311,
    expected: shuffled(deal),
    js: `function selectCard(seed, remaining) {
  let lo = seed % 65536;
  let hi = Math.trunc(seed / 65536);
  for (let size = 52; size >= remaining; size--) {
    let product = lo * 17405 + 2531011;
    hi = (hi * 17405 + lo * 3 + Math.trunc(product / 65536)) % 32768;
    lo = product % 65536;
  }
  return hi % remaining;
}
let deal = ${deal};
for (let n = 52; n > 0; n--) {
  let index = 0;
  for (let k = n; k <= 52; k++) {
    let choice = selectCard(deal, k);
    let prior = index;
    if (k === n) { index = choice; }
    if (k > n) {
      if (choice === prior) { index = k - 1; }
    }
  }
  let rank = Math.trunc(index / 4) + 1;
  let suit = index % 4 + 1;
  console.log(rank * 10 + suit);
}`,
    python: `seed = ${deal}
size = 52
while size > 0:
    start = size
    target = 0
    repeat = 1
    while repeat == 1:
        repeat = 0
        high = seed // 65536
        low = seed % 65536
        available = 52
        replacement = 0
        while start <= available:
            bottom = low * 17405
            sum = bottom + 2531011
            carry = sum // 65536
            upper = high * 17405
            part = low * 3
            next = upper + part
            total = next + carry
            high = total % 32768
            low = sum % 65536
            index = high % available
            if start == size:
                if available == size:
                    target = index
            if start > size:
                if index == target:
                    replacement = available
            available = available - 1
        if start == size:
            repeat = 1
            start = start + 1
        if replacement > 0:
            target = replacement - 1
            start = replacement + 1
            repeat = 1
    face = target // 4
    tens = face * 10
    suit = target % 4
    label = tens + suit
    card = label + 11
    print(card)
    size = size - 1`,
  };
}
export const numberedDeal = dealNumber(617);
