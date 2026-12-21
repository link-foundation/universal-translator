const groups = [2, 3, 5, 11];
export const fairTurns = {
  pageid: 12718,
  revision: 419318,
  expected: groups.flatMap((n) =>
    Array.from(
      { length: 25 },
      (_, i) =>
        Array.from(i.toString(n), (c) => parseInt(c, n)).reduce(
          (a, b) => a + b,
          0
        ) % n
    )
  ),
  js: `function nextTurn(index, players) {
  let total = 0;
  let left = index;
  while (left > 0) {
    total += left % players;
    left = Math.trunc(left / players);
  }
  return total % players;
}
let groups = 11050302;
while (groups > 0) {
  let size = groups % 100;
  groups = Math.trunc(groups / 100);
  for (let index = 0; index < 25; index++) {
    console.log(nextTurn(index, size));
  }
}`,
  python: `groups = 2030511
width = 1000000
while width > 0:
    base = groups // width
    groups = groups % width
    width = width // 100
    index = 0
    owner = 0
    while index < 25:
        print(owner)
        owner = owner + 1
        index = index + 1
        word = index
        remainder = word % base
        while remainder == 0:
            owner = owner + 1
            word = word // base
            remainder = word % base
        owner = owner % base`,
};
