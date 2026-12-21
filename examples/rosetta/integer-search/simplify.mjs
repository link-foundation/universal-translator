import { pack } from './packed.mjs';
import { indent } from './primes.mjs';
const heights = [0, 1, -1, 50, 60, 70, 81, 90, 90, 90];
const lookup = (index) => `y = 90
if ${index} < 8:
    rest = ${pack(
      heights.slice(0, 4).map((n) => n + 1),
      100
    )}
    count = ${index}
    if ${index} > 3:
        rest = ${pack(
          heights.slice(4, 8).map((n) => n + 1),
          100
        )}
        count = count - 4
    while count > 0:
        rest = rest // 100
        count = count - 1
    y = rest % 100
    y = y - 1`;
const ordinate = (index, variable) => `let ${variable} = 90;
${heights
  .slice(0, 7)
  .map(
    (height, i) => `  if (${index} === ${i}) {
    ${variable} = ${height < 0 ? '0 - 1' : height};
  }`
  )
  .join('\n')}`;
export const simplify = {
  pageid: 11514,
  revision: 419362,
  expected: [0, 0, 2, -1, 3, 50, 7, 90, 9, 90],
  // A depth-first traversal needs only a stack of right endpoints.
  // Ties in absolute cross product go to the first interior vertex.
  js: `let pending = 9;
let start = 0;
console.log(start);
let base = 0;
console.log(base);
while (pending > 0) {
  const end = pending % 10;
  const dx = (end - start) * 10;
${indent(ordinate('end', 'last'))}
  const dy = last - base;
  let maximum = 0;
  let split = 0;
  for (let i = start + 1; i < end; i++) {
${indent(ordinate('i', 'height'), 2)}
    let area = dx * (height - base) - dy * (i - start) * 10;
    if (area < 0) {
      area = 0 - area;
    }
    if (area > maximum) {
      maximum = area;
      split = i;
    }
  }
  if (maximum * maximum > 100 * (dx * dx + dy * dy)) {
    pending = pending * 10 + split;
  } else {
    start = end;
    console.log(start);
    base = last;
    console.log(base);
    pending = Math.trunc(pending / 10);
  }
}`,
  // Refine all retained intervals in passes. X steps are one unit
  // and y values are tenths, so compare squared areas with squared
  // segment lengths in tenths, without taking a square root.
  python: `keep = 513
changed = 1
while changed > 0:
    phase = changed
    changed = 0
    if phase == 2:
        origin = 0
        print(origin)
        print(origin)
    start = 0
    base = 0
    end = 1
    bit = 2
    first = 1
    while end <= 9:
        retained = keep // bit
        retained = retained % 2
        if retained == 1:
${indent(lookup('end'), 3)}
            last = y
            if phase == 2:
                print(end)
                print(last)
            dx = end - start
            dy = last - base
            best = dx * dx
            best = best * 100
            vertical = dy * dy
            best = best + vertical
            selected = 0
            place = first * 2
            i = start + 1
            while i < end:
${indent(lookup('i'), 4)}
                x = i - start
                horizontal = dy * x
                height = y - base
                vertical = dx * height
                area = vertical - horizontal
                squared = area * area
                if squared > best:
                    best = squared
                    selected = place
                i = i + 1
                place = place * 2
            if selected > 0:
                changed = 1
                keep = keep + selected
            start = end
            base = last
            first = bit
        bit = bit * 2
        end = end + 1
    if changed == 0:
        if phase == 1:
            changed = 2`,
};
