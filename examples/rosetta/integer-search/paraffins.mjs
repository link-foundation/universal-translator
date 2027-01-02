// With 17 vertices there is exactly one centroid. Its branches have at
// most eight carbons each. Treat a hydrogen as a branch of size zero.
// Rooted carbon branches have three free bonds, the centroid has four.
export const paraffins = {
  pageid: 8178,
  revision: 417517,
  expected: [24894],
  // Burnside's lemma: count assignments fixed by each cycle type of
  // S3 or S4. A cycle of length r consumes r identical branches.
  js: `function count(small, large, size) {
  let packed = small;
  let radix = 10;
  let shift = size;
  if (size > 5) {
    radix = 100;
    packed = large;
    shift = size - 6;
  }
  for (let i = 0; i < shift; i++) {
    packed = Math.trunc(packed / radix);
  }
  return packed % radix;
}
let small = 1;
let large = 0;
let place = 10;
let size = 1;
while (size <= 17) {
  let total = 0;
  let limit = size - 1;
  let outer = 0;
  if (size === 17) {
    limit = 8;
    outer = 8;
  }
  for (let a = 0; a <= outer; a++) {
    let ca = count(small, large, a);
    for (let b = 0; b <= limit; b++) {
      let cb = count(small, large, b);
      for (let c = 0; c <= limit; c++) {
        let cc = count(small, large, c);
        let d = size - 1 - a - b - c;
        if (d >= 0 && d <= limit) {
          total += ca * cb * cc * count(small, large, d);
        }
      }
      if (size === 17) {
        let d = 16 - a - 2 * b;
        if (d >= 0 && d <= limit) {
          total += 6 * ca * cb * count(small, large, d);
        }
        if (2 * a + 2 * b === 16) {
          total += 3 * ca * cb;
        }
        if (a + 3 * b === 16) {
          total += 8 * ca * cb;
        }
      }
    }
  }
  if (size === 17) {
    total += 6 * count(small, large, 4);
    console.log(Math.trunc(total / 24));
  } else {
    for (let k = 0; k <= limit; k++) {
      let remaining = limit - 2 * k;
      if (remaining >= 0) {
        total += 3 * count(small, large, k) * count(small, large, remaining);
      }
      if (3 * k === limit) {
        total += 2 * count(small, large, k);
      }
    }
    let value = Math.trunc(total / 6);
    if (size === 6) {
      place = 1;
    }
    if (size < 6) {
      small += value * place;
      place *= 10;
    } else {
      large += value * place;
      if (size < 8) {
        place *= 100;
      }
    }
  }
  size++;
  if (size === 9) {
    size = 17;
  }
}`,
  // Enumerate nondecreasing branch sizes. If a size with r available
  // shapes occurs m times, its contribution is choose(r + m - 1, m).
  // Insert one extra empty branch when counting the three-bond roots.
  python: `small = 1
large = 0
place = 10
size = 1
while size <= 17:
    total = 0
    limit = size - 1
    outer = 0
    if size == 17:
        limit = 8
        outer = 4
    a = 0
    while a <= outer:
        b = a
        while b <= limit:
            c = b
            while c <= limit:
                d = size - 1
                d = d - a
                d = d - b
                d = d - c
                if c <= d:
                    if d <= limit:
                        ways = 1
                        previous = 99
                        used = 0
                        index = 0
                        while index < 4:
                            branch = a
                            if index == 1:
                                branch = b
                            if index == 2:
                                branch = c
                            if index == 3:
                                branch = d
                            if branch != previous:
                                used = 0
                            previous = branch
                            cells = small
                            radix = 10
                            shift = branch
                            if branch > 5:
                                radix = 100
                                cells = large
                                shift = branch - 6
                            while shift > 0:
                                cells = cells // radix
                                shift = shift - 1
                            available = cells % radix
                            factor = available + used
                            product = ways * factor
                            used = used + 1
                            ways = product // used
                            index = index + 1
                        total = total + ways
                c = c + 1
            b = b + 1
        a = a + 1
    if size == 17:
        print(total)
    if size < 9:
        if size == 6:
            place = 1
        term = total * place
        if size <= 5:
            small = small + term
            place = place * 10
        if size > 5:
            large = large + term
            if size < 8:
                place = place * 100
    size = size + 1
    if size == 9:
        size = 17`,
};
