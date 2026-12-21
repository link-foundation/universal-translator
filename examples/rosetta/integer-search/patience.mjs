// The sorting harness supports up to seven cards. Retain every duplicate.
// Store the index of the card below each card and the top index of each
// pile. Positions are one-based so zero can mark the bottom of a pile.
export const patience = {
  pageid: 9698,
  revision: 417923,
  js: `let tops = 0;
let links = 0;
let place = 1;
for (let index = 1; index <= size; index++) {
  let card = Math.trunc(packed / place) % 8;
  let pile = 1;
  let done = 0;
  while (done === 0) {
    let top = Math.trunc(tops / pile) % 8;
    let limit = 8;
    if (top > 0) {
      let slot = 1;
      for (let k = 1; k < top; k++) {
        slot *= 8;
      }
      limit = Math.trunc(packed / slot) % 8;
    }
    if (card <= limit) {
      links += top * place;
      tops += (index - top) * pile;
      done = 1;
    }
    pile *= 8;
  }
  place *= 8;
}
let result = 0;
let output = 1;
while (tops > 0) {
  let best = 8;
  let take = 0;
  let remove = 0;
  let scan = 1;
  while (scan <= tops) {
    let candidate = Math.trunc(tops / scan) % 8;
    if (candidate > 0) {
      let offset = 1;
      for (let step = 1; step < candidate; step++) {
        offset *= 8;
      }
      let item = Math.trunc(packed / offset) % 8;
      if (item < best) {
        best = item;
        take = scan;
        remove = candidate - Math.trunc(links / offset) % 8;
      }
    }
    scan *= 8;
  }
  result += best * output;
  output *= 8;
  tops -= remove * take;
}
packed = result;`,
  // Keep the labels of the piles next to the original cards. Rebuild
  // the exposed cards from the surviving labels during the merge.
  python: `labels = 0
tops = 0
scan = head
while scan > 0:
    item = packed // scan
    item = item % 10
    card = item + 1
    slot = 1
    pile = 1
    done = 0
    while done == 0:
        value = tops // slot
        value = value % 10
        limit = value
        if value == 0:
            limit = 9
        if card <= limit:
            change = card - value
            move = change * slot
            tops = tops + move
            tag = pile * scan
            labels = labels + tag
            done = 1
        slot = slot * 10
        pile = pile + 1
    scan = scan // 10
result = 0
while labels > 0:
    best = 8
    take = 0
    seen = 0
    position = 1
    while position <= head:
        tag = labels // position
        tag = tag % 10
        if tag > 0:
            mark = 1
            index = 1
            while index < tag:
                mark = mark * 10
                index = index + 1
            old = seen // mark
            old = old % 10
            if old == 0:
                seen = seen + mark
                value = packed // position
                value = value % 10
                if value < best:
                    best = value
                    take = tag * position
        position = position * 10
    labels = labels - take
    result = result * 10
    result = result + best
packed = result`,
};
