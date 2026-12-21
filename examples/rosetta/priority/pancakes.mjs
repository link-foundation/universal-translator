// See examples/rosetta/pancake-numbers.mjs for the complete distance
// check with explicit string keys. The columns are size, diameter,
// first farthest stack (shortest flips first), and greedy flip count.
// The programs store the top pancake in the units place, so appending
// a digit to the reversed prefix extends the next flip by one pancake.
export const pancakes = {
  pageid: 13100,
  revision: 418671,
  name: 'pancakes',
  inputs: [[1], [2], [3], [4], [5], [6], [7], [8], [9]],
  expected: [
    '1 0 1 0',
    '2 1 21 1',
    '3 3 132 3',
    '4 4 4231 4',
    '5 5 51324 5',
    '6 7 536142 9',
    '7 8 6241735 10',
    '8 9 13246857 9',
    '9 10 423157968 10',
  ],
  javascript: `function pancakes(n) {
  let total = 1;
  let start = 0;
  for (let k = n; k > 0; k--) {
    total *= k;
    start = start * 10 + k;
  }
  const slots = 2 * total + 1;
  const seen = new Array(slots).fill(0);
  const queue = new Array(total).fill(0);
  seen[start % slots] = start;
  queue[0] = start;
  let begin = 0;
  let end = 1;
  let depth = 0;
  while (end < total) {
    const stop = end;
    while (begin < stop) {
      let rest = queue[begin];
      let rev = rest % 10;
      rest = Math.trunc(rest / 10);
      let scale = 10;
      for (let i = 1; i < n; i++) {
        rev = 10 * rev + rest % 10;
        rest = Math.trunc(rest / 10);
        scale *= 10;
        const next = rest * scale + rev;
        let pos = next % slots;
        while (seen[pos] !== 0 && seen[pos] !== next) pos = (pos + 1) % slots;
        if (seen[pos] === 0) {
          seen[pos] = next;
          queue[end] = next;
          end++;
        }
      }
      begin++;
    }
    depth++;
  }
  let stack = queue[begin];
  let deck = 0;
  const order = new Array(n).fill(0);
  for (let j = 0; j < n; j++) {
    order[j] = stack % 10;
    deck = deck * 10 + order[j];
    stack = Math.trunc(stack / 10);
  }
  let moves = 0;
  let size = n;
  while (size > 1) {
    if (order[size - 1] === size) {
      size--;
    } else {
      let last = 0;
      while (order[last] !== size) last++;
      if (last === 0) last = size - 1;
      let first = 0;
      while (first < last) {
        const swap = order[first];
        order[first] = order[last];
        order[last] = swap;
        first++;
        last--;
      }
      moves++;
    }
  }
  return \`\${n} \${depth} \${deck} \${moves}\`;
}`,
  python: `def pancakes(n):
    count = 1
    goal = 0
    place = 1
    for value in range(1, n + 1):
        goal += value * place
        place *= 10
        count *= value
    capacity = count * 2 + 1
    visited = [0] * capacity
    work = [0] * count
    work[0] = goal
    visited[goal % capacity] = goal
    current = 0
    pending = 1
    steps = 0
    while pending < count:
        boundary = pending
        for position in range(current, boundary):
            state = work[position]
            prefix = state % 10
            weight = 10
            for width in range(2, n + 1):
                state = state // 10
                prefix = prefix * 10 + state % 10
                weight *= 10
                neighbor = (state // 10) * weight + prefix
                slot = neighbor % capacity
                while visited[slot] != 0 and visited[slot] != neighbor:
                    slot = (slot + 1) % capacity
                if visited[slot] == 0:
                    visited[slot] = neighbor
                    work[pending] = neighbor
                    pending += 1
        current = boundary
        steps += 1
    example = work[current]
    row = 0
    for i in range(n):
        row = row * 10 + example % 10
        example = example // 10
    example = work[current]
    greedy = 0
    height = n
    while height > 1:
        tail = example
        length = 1
        while tail % 10 != height:
            tail = tail // 10
            length += 1
        if length == height:
            height -= 1
        else:
            if length == 1:
                length = height
            flip = 0
            scale = 1
            for j in range(length):
                flip = 10 * flip + example % 10
                example = example // 10
                scale *= 10
            example = scale * example + flip
            greedy += 1
    return f"{n} {steps} {row} {greedy}"`,
  go: `func pancakes(n int) string {
    count := 1
    sorted := 0
    for v := n; v >= 1; v-- {
        count *= v
        sorted = sorted * 10 + v
    }
    length := 2 * count + 1
    keys := make([]int, length)
    states := make([]int, count)
    keys[sorted % length] = sorted
    states[0] = sorted
    head := 0
    used := 1
    boundary := 1
    layers := 0
    for used < count {
        for head < boundary {
            code := states[head]
            reversed := code % 10
            suffix := code / 10
            power := 10
            for k := 2; k <= n; k++ {
                reversed = reversed * 10 + suffix % 10
                suffix = suffix / 10
                power *= 10
                key := power * suffix + reversed
                slot := key % length
                for keys[slot] != key && keys[slot] != 0 {
                    slot = (slot + 1) % length
                }
                if keys[slot] == 0 {
                    states[used] = key
                    keys[slot] = key
                    used++
                }
            }
            head++
        }
        boundary = used
        layers++
    }
    display := 0
    example := states[head]
    stack := make([]int, n)
    for i := 0; i < n; i++ {
        stack[i] = example % 10
        example = example / 10
        display = display * 10 + stack[i]
    }
    greedy := 0
    for size := n; size > 1; size-- {
        for stack[size - 1] != size {
            pos := 0
            for stack[pos] != size {
                pos++
            }
            if pos == 0 {
                pos = size - 1
            }
            for j := 0; 2 * j < pos; j++ {
                temp := stack[j]
                stack[j] = stack[pos - j]
                stack[pos - j] = temp
            }
            greedy++
        }
    }
    return fmt.Sprintf("%v %v %v %v", n, layers, display, greedy)
}`,
  rust: `fn pancakes(n: i64) -> String {
    let mut total = 1;
    let mut root = 0;
    for k in 1..(n + 1) {
        total *= k;
        root = root * 10 + n + 1 - k;
    }
    let size = total * 2 + 1;
    let mut seen = vec![0; size as usize];
    let mut queue = vec![0; total as usize];
    seen[(root % size) as usize] = root;
    queue[0] = root;
    let mut first = 0;
    let mut end = 1;
    let mut distance = 0;
    while end < total {
        let stop = end;
        for i in first..stop {
            let code = queue[i as usize];
            let mut prefix = code % 10;
            let mut scale = 10;
            let mut width = 1;
            while width < n {
                width += 1;
                let tail = code / scale;
                prefix = prefix * 10 + tail % 10;
                scale *= 10;
                let other = tail / 10 * scale + prefix;
                let mut index = other % size;
                while seen[index as usize] != 0 && seen[index as usize] != other {
                    index = (index + 1) % size;
                }
                if seen[index as usize] == 0 {
                    queue[end as usize] = other;
                    seen[index as usize] = other;
                    end += 1;
                }
            }
        }
        first = stop;
        distance += 1;
    }
    let mut digits = queue[first as usize];
    let mut rendered = 0;
    let mut stack = vec![0; n as usize];
    let mut j = 0;
    while j < n {
        stack[j as usize] = digits % 10;
        rendered = rendered * 10 + digits % 10;
        digits = digits / 10;
        j += 1;
    }
    let mut moves = 0;
    let mut last = n - 1;
    while last > 0 {
        if stack[last as usize] == last + 1 {
            last -= 1;
        } else {
            let mut b = last;
            if stack[0] != last + 1 {
                while stack[b as usize] != last + 1 {
                    b -= 1;
                }
            }
            let mut a = 0;
            while a < b {
                let x = stack[a as usize];
                stack[a as usize] = stack[b as usize];
                stack[b as usize] = x;
                a += 1;
                b -= 1;
            }
            moves += 1;
        }
    }
    return format!("{} {} {} {}", n, distance, rendered, moves);
}`,
};
