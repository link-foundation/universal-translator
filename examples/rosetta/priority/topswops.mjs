// A face-down card is zero until it reaches the top. Only that card
// needs a choice. Assigning 1 ends the game immediately, so its score
// is already included before branching on the remaining values.
export const topswops = {
  pageid: 9105,
  revision: 419951,
  name: 'topswops',
  inputs: Array.from({ length: 10 }, (_, i) => [i + 1]),
  expected: [
    '1 0',
    '2 1',
    '3 2',
    '4 4',
    '5 7',
    '6 10',
    '7 16',
    '8 22',
    '9 30',
    '10 38',
  ],
  javascript: `function topswops(n) {
  const decks = new Array(n * n).fill(0);
  const used = new Array(n + 1).fill(0);
  const choices = new Array(n).fill(1);
  const turns = new Array(n).fill(0);
  let best = 0;
  let depth = 0;
  while (depth >= 0) {
    let card = choices[depth];
    used[card] = 0;
    card++;
    while (card <= n && used[card] !== 0) card++;
    if (card > n) {
      choices[depth] = 1;
      depth--;
    } else {
      choices[depth] = card;
      used[card] = 1;
      const base = depth * n;
      const next = base + n;
      for (let i = 1; i < card; i++) decks[next + i - 1] = decks[base + card - i];
      decks[next + card - 1] = card;
      for (let j = card; j < n; j++) decks[next + j] = decks[base + j];
      let total = turns[depth] + 1;
      while (decks[next] > 0) {
        let start = next;
        let end = next + decks[next] - 1;
        while (start < end) {
          const saved = decks[start];
          decks[start] = decks[end];
          decks[end] = saved;
          start++;
          end--;
        }
        total++;
      }
      if (total > best) best = total;
      depth++;
      turns[depth] = total;
    }
  }
  return \`\${n} \${best}\`;
}`,
  python: `def topswops(n):
    rows = [0] * (n * n)
    pending = [0] * n
    order = [0] * n
    moves = [0] * n
    for i in range(1, n):
        order[i] = i + 1
    most = 0
    size = n - 1
    while size > 0:
        slot = pending[size]
        if slot > 0:
            saved = order[size]
            order[size] = order[slot]
            order[slot] = saved
        if slot == size:
            pending[size] = 0
            size += 1
            if size == n:
                break
        else:
            slot += 1
            pending[size] = slot
            card = order[slot]
            order[slot] = order[size]
            order[size] = card
            src = size * n
            dest = src - n
            rows[dest] = card
            for j in range(1, n):
                rows[dest+j] = rows[src+j]
            count = moves[size]
            while rows[dest] != 0:
                a = dest
                b = dest + rows[dest] - 1
                while a < b:
                    value = rows[b]
                    rows[b] = rows[a]
                    rows[a] = value
                    a += 1
                    b -= 1
                count += 1
            if most < count:
                most = count
            if size > 1:
                size -= 1
                moves[size] = count
    return f"{n} {most}"`,
  go: `func topswops(n int) string {
    stack := make([]int, n*n)
    tried := make([]int, n)
    present := make([]int, n+1)
    scores := make([]int, n)
    level := 0
    longest := 0
    for level >= 0 {
        c := tried[level]
        if c == 0 {
            c = n+1
        } else {
            present[c] = 0
        }
        c--
        for c > 1 && present[c] == 1 {
            c--
        }
        if c == 1 {
            tried[level] = 0
            level--
        } else {
            tried[level] = c
            present[c] = 1
            row := (level+1)*n
            stack[row] = c
            for k := 1; k < n; k++ {
                stack[row+k] = stack[row+k-n]
            }
            score := scores[level]
            for stack[row] > 0 {
                stop := stack[row]
                for i := 0; i < stop/2; i++ {
                    other := row+stop-1-i
                    tmp := stack[other]
                    stack[other] = stack[row+i]
                    stack[row+i] = tmp
                }
                score++
            }
            if longest < score {
                longest = score
            }
            level++
            scores[level] = score
        }
    }
    return fmt.Sprintf("%v %v", n, longest)
}`,
  rust: `fn topswops(n: i64) -> String {
    let mut cards = vec![0; (n*n) as usize];
    let mut next = vec![2; n as usize];
    let mut taken = vec![0; (n+1) as usize];
    let mut lengths = vec![0; n as usize];
    let mut depth = 0;
    let mut record = 0;
    while depth >= 0 {
        let mut face = next[depth as usize];
        while face <= n && taken[face as usize] == 1 {
            face += 1;
        }
        if face > n {
            next[depth as usize] = 2;
            if depth == 0 {
                break;
            }
            depth -= 1;
            let prior = next[depth as usize] - 1;
            taken[prior as usize] = 0;
        } else {
            next[depth as usize] = face + 1;
            taken[face as usize] = 1;
            let pos = n * depth;
            let target = pos + n;
            cards[pos as usize] = face;
            for k in 0..n {
                let mut from = k;
                if k < face {
                    from = face - 1 - k;
                }
                cards[(target + k) as usize] = cards[(pos + from) as usize];
            }
            let mut steps = lengths[depth as usize] + 1;
            while cards[target as usize] > 0 {
                let mut low = target;
                let mut high = low + cards[target as usize] - 1;
                while low < high {
                    let old = cards[low as usize];
                    cards[low as usize] = cards[high as usize];
                    cards[high as usize] = old;
                    low += 1;
                    high -= 1;
                }
                steps += 1;
            }
            if steps > record {
                record = steps;
            }
            depth += 1;
            lengths[depth as usize] = steps;
        }
    }
    return format!("{} {}", n, record);
}`,
};
