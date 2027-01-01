// A +z orthographic camera observes the highest occupied voxel. Intensities
// 1 to 21 encode z = -10 to 10. Zero denotes empty space.
const image = [];
for (let y = 10; y >= -10; y--) {
  for (let x = -10; x <= 10; x++) {
    let pixel = 0;
    for (let z = -10; z <= 10; z++) {
      if (
        x ** 2 + y ** 2 + z ** 2 <= 100 &&
        (x - 4) ** 2 + (y - 3) ** 2 + (z - 9) ** 2 > 36
      ) {
        pixel = z + 11;
      }
    }
    image.push(pixel);
  }
}

export const sphereCut = {
  pageid: 6826,
  revision: 415754,
  expected: image,
  js: `for (let row = 0; row < 21; row++) {
  const y = 10 - row;
  for (let column = 0; column < 21; column++) {
    const x = column - 10;
    const room = 100 - x * x - y * y;
    const cut = 36 - (x - 4) * (x - 4) - (y - 3) * (y - 3);
    let pixel = 0;
    if (room >= 0) {
      let depth = 0;
      while ((depth + 1) * (depth + 1) <= room) {
        depth++;
      }
      while ((depth - 9) * (depth - 9) <= cut) {
        depth--;
      }
      pixel = depth + 11;
    }
    console.log(pixel);
  }
}`,
  // March from the front of the volume to the first occupied sample.
  python: `row = 0
while row < 21:
    y = 10 - row
    column = 0
    while column < 21:
        x = column - 10
        large = x * x
        term = y * y
        large = large + term
        dx = x - 4
        dy = y - 3
        small = dx * dx
        term = dy * dy
        small = small + term
        level = 21
        pixel = 0
        while level > 0:
            z = level - 11
            distance = z * z
            distance = distance + large
            if distance <= 100:
                dz = z - 9
                inside = dz * dz
                inside = inside + small
                if inside > 36:
                    pixel = level
                    level = 1
            level = level - 1
        print(pixel)
        column = column + 1
    row = row + 1`,
};
