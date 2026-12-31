// Replay the same draws in every profile. The multiplier is 1 mod 4 and
// the increment is odd, giving the LCG a full period of 65,536.
// The climber takes a step before each batch of five insertions. An
// insertion below the occupied step moves the climber up with that step.
export const longStairs = {
  pageid: 13995,
  revision: 420849,
  expected: [
    2070, 1030, 2074, 1031, 2078, 1032, 2083, 1032, 2088, 1032, 2092, 1033,
    2096, 1034, 2100, 1035, 2103, 1037, 2105, 1040,
  ],
  js: `let climbed = 0;
let height = 100;
let seed = 14;
for (let second = 1; second <= 609; second++) {
  climbed++;
  for (let extra = 0; extra < 5; extra++) {
    const width = Math.trunc(65536 / (height - 1));
    let sample = 65536;
    while (sample >= width * (height - 1)) {
      seed = (25173 * seed + 13849) % 65536;
      sample = seed;
    }
    const gap = 1 + Math.trunc(sample / width);
    if (gap < climbed) {
      climbed++;
    }
    height++;
  }
  if (second >= 600) {
    console.log(climbed);
    console.log(height - climbed);
  }
}`,
  // Count steps still ahead. Compare the random draw to the first bucket ahead.
  python: `ahead = 100
seed = 14
elapsed = 0
while elapsed < 609:
    ahead = ahead - 1
    added = 0
    while added < 5:
        gaps = elapsed * 5
        gaps = gaps + 99
        gaps = gaps + added
        below = gaps - ahead
        width = 65536 // gaps
        cutoff = below * width
        ceiling = gaps * width
        sample = ceiling
        while ceiling <= sample:
            seed = seed * 25173
            seed = seed + 13849
            seed = seed % 65536
            sample = seed
        if cutoff <= sample:
            ahead = ahead + 1
        added = added + 1
    elapsed = elapsed + 1
    if elapsed > 599:
        height = elapsed * 5
        height = height + 100
        climbed = height - ahead
        print(climbed)
        print(ahead)`,
};
