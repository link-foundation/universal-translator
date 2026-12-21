// A leading prefix L means frac(j * log10(2)) falls in the interval
// [frac(log10(L)), frac(log10(L+1))). Find the first visit by stepping.
// From a hit, the first two shifts that extend the overlap reach opposite
// ends of the interval. Their sum returns the remaining middle points.
// Use 15 fractional digits so every addition is exact in JavaScript.
// experiments/issue-57-session/leading-powers.py derives the shifts and
// verifies each rank independently with upper and lower sums of floors.
export const leadingPowers = {
  pageid: 12699,
  revision: 418657,
  name: 'leading',
  inputs: [
    [12, 1],
    [12, 2],
    [12, 3],
    [12, 4],
    [12, 5],
    [123, 1],
    [123, 2],
    [123, 3],
    [123, 45],
    [123, 12345],
    [123, 678910],
  ],
  expected: [7, 80, 90, 100, 110, 90, 379, 575, 12710, 3510491, 193060223],
  javascript: `function leading(prefix, rank) {
  let low = 79181246047625;
  let high = 113943352306837;
  let up = 10299956639812;
  let down = 24810316529373;
  let first = 10;
  let second = 73;
  if (prefix === 123) {
    low = 89905111439398;
    high = 93421685162235;
    up = 1879150140314;
    down = 2331253109435;
    first = 196;
    second = 289;
  }
  let angle = 0;
  let power = 0;
  while (angle < low || angle >= high) {
    angle = (angle + 301029995663981) % 1000000000000000;
    power++;
  }
  for (let hit = 1; hit < rank; hit++) {
    if (angle + up < high) {
      power += first;
      angle += up;
    } else if (angle - down >= low) {
      power += second;
      angle -= down;
    } else {
      power += first + second;
      angle += up - down;
    }
  }
  return power;
}`,
  python: `def leading(prefix, rank):
    start = 89905111439398
    end = 93421685162235
    positive = 1879150140314
    negative = 2331253109435
    forward = 196
    backward = 289
    if prefix == 12:
        start = 79181246047625
        end = 113943352306837
        positive = 10299956639812
        negative = 24810316529373
        forward = 10
        backward = 73
    j = 1
    phase = 301029995663981
    while phase < start or phase >= end:
        j += 1
        phase += 301029995663981
        if phase >= 1000000000000000:
            phase -= 1000000000000000
    position = phase - start
    width = end - start
    count = 1
    while count < rank:
        if position >= negative:
            j += backward
            position -= negative
        elif position + positive < width:
            j += forward
            position += positive
        else:
            j += forward + backward
            position -= negative - positive
        count += 1
    return j`,
  go: `func leading(prefix int, rank int) int {
    lower := 79181246047625
    upper := 113943352306837
    rise := 10299956639812
    fall := 24810316529373
    a := 10
    b := 73
    if prefix == 123 {
        lower = 89905111439398
        upper = 93421685162235
        rise = 1879150140314
        fall = 2331253109435
        a = 196
        b = 289
    }
    exponent := 0
    fraction := 0
    for fraction < lower || fraction >= upper {
        fraction = (fraction + 301029995663981) % 1000000000000000
        exponent++
    }
    for i := 1; i < rank; i++ {
        next := fraction + rise
        if next < upper {
            exponent += a
            fraction = next
        } else {
            if fraction - fall < lower {
                exponent += a
                fraction = next
            }
            exponent += b
            fraction -= fall
        }
    }
    return exponent
}`,
  rust: `fn leading(prefix: i64, rank: i64) -> i64 {
    let mut left: i64 = 89905111439398;
    let mut right: i64 = 93421685162235;
    let mut increase: i64 = 1879150140314;
    let mut decrease: i64 = 2331253109435;
    let mut shorter = 196;
    let mut longer = 289;
    if prefix == 12 {
        left = 79181246047625;
        right = 113943352306837;
        increase = 10299956639812;
        decrease = 24810316529373;
        shorter = 10;
        longer = 73;
    }
    let mut power = 0;
    let mut shift: i64 = 0;
    while shift < left || shift >= right {
        power += 1;
        shift = (shift + 301029995663981) % 1000000000000000;
    }
    let mut remaining = rank - 1;
    while remaining > 0 {
        if shift < right - increase {
            shift += increase;
            power += shorter;
        } else if shift >= left + decrease {
            shift -= decrease;
            power += longer;
        } else {
            shift = shift + increase - decrease;
            power += shorter + longer;
        }
        remaining -= 1;
    }
    return power;
}`,
};
