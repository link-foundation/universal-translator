const rod = {
  pageid: 11987,
  revision: 420991,
  plot: { kind: 'rod' },
  expected: [...'|/-\\'].flatMap((glyph) => [250, glyph.codePointAt(0)]),
  js: `for (let frame = 0; frame < 4; frame++) {
  let glyph = 124;
  if (frame === 1) {
    glyph = 47;
  }
  if (frame === 2) {
    glyph = 45;
  }
  if (frame === 3) {
    glyph = 92;
  }
  console.log(250);
  console.log(glyph);
}`,
  python: `step = 1000 // 4
elapsed = 0
while elapsed < 1000:
    print(step)
    character = 92
    if elapsed < 750:
        character = 45
    if elapsed < 500:
        character = 47
    if elapsed == 0:
        character = 124
    print(character)
    elapsed = elapsed + step`,
};

// Each bar follows two parabolic arcs, easing into the turns at phases
// 0 and 20. The second program integrates the first differences.
const bars = {
  pageid: 12391,
  revision: 416327,
  plot: { kind: 'bars' },
  expected: Array.from({ length: 6 }, (_, index) => [
    15 + index * 52,
    ...Array.from({ length: 40 }, (unused, frame) => {
      const t = (frame + index * 4) % 40;
      const distance = Math.min(t, 40 - t);
      return distance <= 10
        ? 20 + 2 * distance ** 2
        : 420 - 2 * (20 - distance) ** 2;
    }),
  ]).flat(),
  js: `for (let bar = 0; bar < 6; bar++) {
  console.log(15 + 52 * bar);
  for (let frame = 0; frame < 40; frame++) {
    const t = (frame + 4 * bar + 10) % 40;
    const x = t % 20;
    const offset = 2 * x * (20 - x);
    let y = 220 - offset;
    if (t > 19) {
      y = 220 + offset;
    }
    console.log(y);
  }
}`,
  python: `hue = 15
skip = 0
while hue < 300:
    print(hue)
    y = 20
    phase = 0
    frame = 0
    stop = skip + 40
    while frame < stop:
        if skip <= frame:
            print(y)
        delta = phase * 4
        delta = delta + 2
        if phase > 9:
            delta = 80 - delta
        if phase > 29:
            delta = phase * 4
            delta = delta - 158
        y = y + delta
        phase = phase + 1
        phase = phase % 40
        frame = frame + 1
    skip = skip + 4
    hue = hue + 52`,
};

// A stride takes eight frames. The head leads the shell, then slows
// position as the tail catches up. The endpoints are both off stage.
const snail = {
  pageid: 22178,
  revision: 420788,
  plot: { kind: 'snail' },
  expected: Array.from({ length: 81 }, (_, i) => {
    const reach = 4 - Math.abs((i % 8) - 4);
    return [10 * i - 250, 6 * reach, reach * (8 - reach)];
  }).flat(),
  js: `for (let frame = 0; frame < 81; frame++) {
  let reach = frame % 8;
  if (reach > 4) {
    reach = 8 - reach;
  }
  console.log(frame * 10 - 250);
  console.log(reach * 6);
  console.log(reach * (8 - reach));
}`,
  python: `x = 0 - 250
extension = 0
change = 6
while x <= 550:
    print(x)
    print(extension)
    stretch = extension // 6
    remainder = 4 - stretch
    square = remainder * remainder
    rise = 16 - square
    print(rise)
    if extension == 24:
        change = 0 - 6
    if extension == 0:
        change = 6
    extension = extension + change
    x = x + 10`,
};

export const frameSequences = [rod, bars, snail];
