// Start the dictionaries with A=1 and B=2. The fourth output
// references a phrase just before the decoder adds it (the KwKwK case).
const word = 'ABABABABA';
export const phraseCodes = {
  pageid: 1325,
  revision: 420503,
  expected: [1, 2, 3, 5, 4, ...Array.from(word, (c) => (c === 'A' ? 1 : 2))],
  js: `let input = 121212121;
let dictionary = 0;
let slot = 1;
let codes = 0;
let place = 1;
let prefix = input % 10;
input = Math.trunc(input / 10);
while (input > 0) {
  let letter = input % 10;
  input = Math.trunc(input / 10);
  let edge = prefix * 2 + letter - 1;
  let copy = dictionary;
  let found = 0;
  let code = 3;
  while (copy > 0) {
    if (copy % 16 === edge) { found = code; }
    code++;
    copy = Math.trunc(copy / 16);
  }
  if (found === 0) {
    codes += place * prefix;
    place *= 10;
    dictionary += edge * slot;
    slot *= 16;
    prefix = letter;
  }
  if (found > 0) { prefix = found; }
}
codes += place * prefix;
let stream = codes;
while (stream > 0) {
  console.log(stream % 10);
  stream = Math.trunc(stream / 10);
}
dictionary = 0;
slot = 1;
let previous = 0;
let next = 3;
while (codes > 0) {
  let entry = codes % 10;
  codes = Math.trunc(codes / 10);
  let cursor = entry;
  if (entry === next) { cursor = previous; }
  let stack = 0;
  while (cursor > 2) {
    let links = dictionary;
    for (let i = 3; i < cursor; i++) { links = Math.trunc(links / 16); }
    let link = links % 16;
    stack = stack * 10 + link % 2 + 1;
    cursor = Math.trunc(link / 2);
  }
  console.log(cursor);
  while (stack > 0) {
    console.log(stack % 10);
    stack = Math.trunc(stack / 10);
  }
  if (entry === next) { console.log(cursor); }
  if (previous > 0) {
    dictionary += (previous * 2 + cursor - 1) * slot;
    slot *= 16;
    next++;
  }
  previous = entry;
}`,
  python: `bits = 682
power = 256
book = 98
slot = 1024
phrase = 1
stream = 0
factor = 1
current = 0
while power > 0:
    value = bits // power
    bit = value % 2
    power = power // 2
    twice = phrase * 2
    candidate = twice + bit
    table = book
    found = 0
    code = 1
    while table > 0:
        item = table % 32
        if item == candidate:
            found = code
        table = table // 32
        code = code + 1
    if found > 0:
        current = found
        phrase = candidate
    if found == 0:
        print(current)
        shift = current * factor
        stream = stream + shift
        factor = factor * 10
        add = candidate * slot
        book = book + add
        slot = slot * 32
        phrase = 2 + bit
        current = bit + 1
print(current)
shift = current * factor
stream = stream + shift
book = 98
slot = 1024
last = 0
head = 0
while stream > 0:
    index = stream % 10
    stream = stream // 10
    table = book
    while index > 1:
        table = table // 32
        index = index - 1
    phrase = table % 32
    if phrase == 0:
        twice = last * 2
        phrase = twice + head
    power = 1
    test = phrase // 2
    while power <= test:
        power = power * 2
    power = power // 2
    first = phrase // power
    head = first % 2
    if last > 0:
        twice = last * 2
        newword = twice + head
        add = newword * slot
        book = book + add
        slot = slot * 32
    last = phrase
    while power > 0:
        quotient = phrase // power
        bit = quotient % 2
        letter = bit + 1
        print(letter)
        power = power // 2`,
};
