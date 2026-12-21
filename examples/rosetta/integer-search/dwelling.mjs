export const dwelling = {
  pageid: 7321,
  revision: 418325,
  expected: [3, 2, 4, 5, 1],
  // Restrict each floor as soon as the relevant clues apply. Once the
  // first four tenants are placed, the remaining floor is determined.
  js: `for (let baker = 1; baker < 5; baker++) {
  for (let cooper = 2; cooper <= 5; cooper++) {
    for (let fletcher = 2; fletcher < 5; fletcher++) {
      const gap = fletcher - cooper;
      if (baker !== cooper && baker !== fletcher && gap * gap > 1) {
        for (let miller = cooper + 1; miller <= 5; miller++) {
          if (miller !== baker && miller !== fletcher) {
            const smith = 15 - baker - cooper - fletcher - miller;
            const distance = smith - fletcher;
            if (distance * distance > 1) {
              console.log(baker);
              console.log(cooper);
              console.log(fletcher);
              console.log(miller);
              console.log(smith);
            }
          }
        }
      }
    }
  }
}`,
  // Decode the 120 permutations using successive mixed-radix
  // selections from the remaining floors. Apply all clues afterwards.
  python: `rank = 0
while rank < 120:
    rest = rank
    available = 54321
    size = 5
    order = 0
    while size > 0:
        index = rest % size
        rest = rest // size
        scale = 1
        while index > 0:
            scale = scale * 10
            index = index - 1
        upper = available // scale
        lower = available % scale
        digit = upper % 10
        upper = upper // 10
        offset = upper * scale
        available = offset + lower
        order = order * 10
        order = order + digit
        size = size - 1
    smith = order % 10
    order = order // 10
    miller = order % 10
    order = order // 10
    fletcher = order % 10
    order = order // 10
    cooper = order % 10
    baker = order // 10
    valid = 1
    if baker == 5:
        valid = 0
    if cooper == 1:
        valid = 0
    if fletcher == 1:
        valid = 0
    if fletcher == 5:
        valid = 0
    if miller <= cooper:
        valid = 0
    gap = smith - fletcher
    squared = gap * gap
    if squared == 1:
        valid = 0
    gap = fletcher - cooper
    squared = gap * gap
    if squared == 1:
        valid = 0
    if valid == 1:
        print(baker)
        print(cooper)
        print(fletcher)
        print(miller)
        print(smith)
    rank = rank + 1`,
};

export const knapsack = {
  pageid: 1528,
  revision: 418312,
  expected: [9, 0, 11, 54500],
  // Maximize value and break ties in favor of a lighter bag. Weights
  // are tenths and volumes are thousandths of the original units.
  js: `let best = 0;
let lightest = 251;
let panacea = 0;
let ichor = 0;
let gold = 0;
for (let p = 0; p * 25 <= 250; p++) {
  for (let i = 0; p * 25 + i * 15 <= 250; i++) {
    const weight = 3 * p + 2 * i;
    const volume = 25 * p + 15 * i;
    for (let g = 0; weight + 20 * g <= 250 && volume + 2 * g <= 250; g++) {
      const value = 3000 * p + 1800 * i + 2500 * g;
      const mass = weight + 20 * g;
      if (value > best || (value === best && mass < lightest)) {
        best = value;
        lightest = mass;
        panacea = p;
        ichor = i;
        gold = g;
      }
    }
  }
}
console.log(panacea);
console.log(ichor);
console.log(gold);
console.log(best);`,
  // For a fixed number of gold bars and vials, the best feasible
  // number of ampules is the smaller of the two residual capacities.
  python: `best = 0
panacea = 0
ichor = 0
gold = 0
g = 0
while g <= 12:
    used = g * 20
    capacity = 250 - used
    filled = g * 2
    space = 250 - filled
    p = space // 25
    sentinel = 0 - 1
    while p > sentinel:
        mass = p * 3
        if mass <= capacity:
            massleft = capacity - mass
            i = massleft // 2
            volume = p * 25
            remaining = space - volume
            maximum = remaining // 15
            if maximum < i:
                i = maximum
            value = g * 2500
            vials = p * 3000
            value = value + vials
            ampules = i * 1800
            value = value + ampules
            if value > best:
                best = value
                panacea = p
                ichor = i
                gold = g
        p = p - 1
    g = g + 1
print(panacea)
print(ichor)
print(gold)
print(best)`,
};
