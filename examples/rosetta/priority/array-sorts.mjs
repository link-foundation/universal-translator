// Keep the full sorted order observable, including signs and multiplicity.
const samples = [
  [7, -3, 1, 7, 0, -12, 1, 4, 5],
  [],
  [9],
  [1, -1],
  [0, 0, 0, 0],
  [1, 2, 3, 4, 5],
  [6, 5, 4, 3, 2, 1],
  [9, 1, 8, 2, 7, 3, 6, 4, 5, 0],
];
const sortCases = {
  inputs: samples.map((values) => [values]),
  expected: samples.map((values) =>
    [...values].sort((a, b) => a - b).join(' ')
  ),
};
const show = {
  javascript: `  let output = "";
  for (let k = 0; k < n; k++) {
    if (k > 0) {
      output += " ";
    }
    output = \`\${output}\${a[k]}\`;
  }
  return output;`,
  python: `    output = ""
    for k in range(n):
        if k > 0:
            output += " "
        output = f"{output}{a[k]}"
    return output`,
  go: `    output := ""
    for k := 0; k < n; k++ {
        if k > 0 {
            output += " "
        }
        output = fmt.Sprintf("%v%v", output, a[k])
    }
    return output`,
  rust: `    let mut output = String::new();
    for k in 0..n {
        if k > 0 {
            output.push_str(" ");
        }
        output = format!("{}{}", output, a[k as usize]);
    }
    return output;`,
};

const heap = {
  pageid: 2337,
  revision: 418471,
  name: 'heapsort',
  ...sortCases,
  javascript: `function heapsort(a) {
  const n = a.length;
  let start = Math.floor(n / 2);
  let end = n;
  while (end > 1) {
    if (start > 0) {
      start--;
    } else {
      end--;
      const largest = a[0];
      a[0] = a[end];
      a[end] = largest;
    }
    let root = start;
    while (2 * root + 1 < end) {
      let child = 2 * root + 1;
      if (child + 1 < end && a[child + 1] > a[child]) {
        child++;
      }
      if (a[root] < a[child]) {
        const old = a[root];
        a[root] = a[child];
        a[child] = old;
        root = child;
      } else {
        root = end;
      }
    }
  }
${show.javascript}
}`,
  python: `def heapsort(a):
    n = len(a)
    for i in range(1, n):
        j = i
        while j > 0 and a[j] > a[(j - 1) // 2]:
            parent = (j - 1) // 2
            old = a[parent]
            a[parent] = a[j]
            a[j] = old
            j = parent
    count = n
    while count > 1:
        count -= 1
        value = a[count]
        a[count] = a[0]
        hole = 0
        while hole * 2 + 1 < count:
            child = hole * 2 + 1
            if child + 1 < count and a[child] < a[child + 1]:
                child += 1
            a[hole] = a[child]
            hole = child
        while hole > 0 and value > a[(hole - 1) // 2]:
            a[hole] = a[(hole - 1) // 2]
            hole = (hole - 1) // 2
        a[hole] = value
${show.python}`,
  go: `func heapsort(a []int) string {
    n := len(a)
    start := n / 2
    end := n
    for end > 1 {
        if start > 0 {
            start--
        } else {
            end--
            top := a[0]
            a[0] = a[end]
            a[end] = top
        }
        root := start
        value := a[root]
        child := 2 * root + 1
        for child < end {
            if child + 1 < end && a[child + 1] > a[child] {
                child++
            }
            if value >= a[child] {
                child = end
            } else {
                a[root] = a[child]
                root = child
                child = root * 2 + 1
            }
        }
        a[root] = value
    }
${show.go}
}`,
  rust: `fn heapsort(mut a: Vec<i64>) -> String {
    let n = a.len() as i64;
    for i in 1..n {
        let value = a[i as usize];
        let mut j = i;
        while j > 0 && value > a[((j - 1) / 2) as usize] {
            a[j as usize] = a[((j - 1) / 2) as usize];
            j = (j - 1) / 2;
        }
        a[j as usize] = value;
    }
    let mut end = n;
    while end > 1 {
        end -= 1;
        let item = a[end as usize];
        a[end as usize] = a[0];
        let mut root = 0;
        let mut child = 1;
        while child < end {
            if child + 1 < end && a[child as usize] < a[(child + 1) as usize] {
                child += 1;
            }
            if item >= a[child as usize] {
                child = end;
            } else {
                a[root as usize] = a[child as usize];
                root = child;
                child = root * 2 + 1;
            }
        }
        a[root as usize] = item;
    }
${show.rust}
}`,
};

// Bottom-up merge sort starts with singleton runs, doubling their
// width on every pass. Choose the left run first on equal keys.
const merge = {
  pageid: 889,
  revision: 420281,
  name: 'mergesort',
  ...sortCases,
  javascript: `function mergesort(a) {
  const n = a.length;
  const buffer = new Array(n).fill(0);
  let width = 1;
  while (width < n) {
    let start = 0;
    while (start + width < n) {
      const split = start + width;
      let end = split + width;
      if (end > n) {
        end = n;
      }
      let i = start;
      let j = split;
      for (let pos = start; pos < end; pos++) {
        if (j === end || (i < split && a[i] <= a[j])) {
          buffer[pos] = a[i];
          i++;
        } else {
          buffer[pos] = a[j];
          j++;
        }
      }
      for (let p = start; p < end; p++) {
        a[p] = buffer[p];
      }
      start = end;
    }
    width *= 2;
  }
${show.javascript}
}`,
  python: `def mergesort(a):
    n = len(a)
    aux = [0] * n
    size = 1
    while size < n:
        begin = 0
        while begin < n:
            left = begin
            right = begin + size
            limit = begin + 2 * size
            if limit > n:
                limit = n
            for index in range(begin, limit):
                if right < limit and (left == begin + size or a[right] < a[left]):
                    aux[index] = a[right]
                    right += 1
                else:
                    aux[index] = a[left]
                    left += 1
            begin = limit
        for p in range(n):
            a[p] = aux[p]
        size *= 2
${show.python}`,
  go: `func mergesort(a []int) string {
    n := len(a)
    temp := make([]int, n)
    width := 1
    for width < n {
        start := 0
        for start + width < n {
            mid := start + width
            end := mid + width
            if end > n {
                end = n
            }
            for p := start; p < mid; p++ {
                temp[p] = a[p]
            }
            i := start
            j := mid
            pos := start
            for i < mid {
                if j == end || temp[i] <= a[j] {
                    a[pos] = temp[i]
                    i++
                } else {
                    a[pos] = a[j]
                    j++
                }
                pos++
            }
            start = end
        }
        width *= 2
    }
${show.go}
}`,
  rust: `fn mergesort(mut a: Vec<i64>) -> String {
    let n = a.len() as i64;
    let mut buffer = vec![0; n as usize];
    let mut width = 1;
    while width < n {
        let mut start = 0;
        while start + width < n {
            let middle = start + width;
            let mut end = middle + width;
            if end > n {
                end = n;
            }
            for p in start..end {
                buffer[p as usize] = a[p as usize];
            }
            let mut left = start;
            let mut right = middle;
            for j in start..end {
                if right == end || (left < middle && buffer[left as usize] <= buffer[right as usize]) {
                    a[j as usize] = buffer[left as usize];
                    left += 1;
                } else {
                    a[j as usize] = buffer[right as usize];
                    right += 1;
                }
            }
            start = end;
        }
        width *= 2;
    }
${show.rust}
}`,
};

// Consume matches without replacement. The first seven examples come
// from the statement, including both repeated requests and untouched ties.
const rows = [
  ['the cat sat on the mat', 'mat cat', 'the mat sat on the cat'],
  ['the cat sat on the mat', 'cat mat', 'the cat sat on the mat'],
  ['A B C A B C A B C', 'C A C A', 'C B A C B A A B C'],
  ['A B C A B D A B E', 'E A D A', 'E B C A B D A B A'],
  ['A B', 'B', 'A B'],
  ['A B', 'B A', 'B A'],
  ['A B B A', 'B A', 'B A B A'],
  ['one two three', '', 'one two three'],
  ['', '', ''],
];
const words = (s) => (s ? s.split(' ') : []);
const disjoint = {
  pageid: 10147,
  revision: 412024,
  name: 'reorder',
  textLists: true,
  inputs: rows.map(([items, order]) => [words(items), words(order)]),
  expected: rows.map(([, , answer]) => answer),
  javascript: `function reorder(items, order) {
  const selected = new Array(items.length).fill(0);
  for (let i = 0; i < order.length; i++) {
    let j = 0;
    while (j < items.length && (selected[j] !== 0 || items[j] !== order[i])) {
      j++;
    }
    selected[j] = 1;
  }
  let output = "";
  let next = 0;
  for (let p = 0; p < items.length; p++) {
    if (p > 0) {
      output += " ";
    }
    if (selected[p] === 1) {
      output += order[next];
      next++;
    } else {
      output += items[p];
    }
  }
  return output;
}`,
  python: `def reorder(items, order):
    used = [0] * len(order)
    pos = 0
    line = ""
    for i in range(len(items)):
        if i > 0:
            line += " "
        k = 0
        while k < len(order) and (used[k] == 1 or order[k] != items[i]):
            k += 1
        if k == len(order):
            line += items[i]
        else:
            used[k] = 1
            line += order[pos]
            pos += 1
    return line`,
  go: `func reorder(items []string, order []string) string {
    marked := make([]int, len(items))
    for k := 0; k < len(order); k++ {
        j := 0
        for marked[j] != 0 || order[k] != items[j] {
            j++
        }
        marked[j] = 1
    }
    result := ""
    at := 0
    for i := 0; i < len(items); i++ {
        if i != 0 {
            result += " "
        }
        if marked[i] == 0 {
            result += items[i]
        } else {
            result += order[at]
            at++
        }
    }
    return result
}`,
  rust: `fn reorder(items: Vec<String>, order: Vec<String>) -> String {
    let n = items.len() as i64;
    let m = order.len() as i64;
    let mut used = vec![0; m as usize];
    let mut output = String::new();
    let mut pos = 0;
    for i in 0..n {
        if i > 0 {
            output.push_str(" ");
        }
        let mut j = 0;
        while j < m && (used[j as usize] == 1 || order[j as usize] != items[i as usize]) {
            j += 1;
        }
        if j < m {
            used[j as usize] = 1;
            output.push_str(&order[pos as usize]);
            pos += 1;
        } else {
            output.push_str(&items[i as usize]);
        }
    }
    return output;
}`,
};

// Page 20632 revision 420814. Only positive drops count, and each
// threshold belongs to the group on its right.
const data = [
  90, 90, 90, 91, 91, 92, 92, 92, 91, 91, 91, 90, 90, 90, 89, 89, 88, 87, 87,
  87, 86, 86, 86, 85, 85, 86, 86, 87, 87, 88, 89, 89, 89, 90, 90, 91, 91, 91,
  92, 92, 92, 92, 92, 92, 92, 92, 92, 91, 91, 90, 90, 90, 90, 90, 89, 89, 89,
  89, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89,
  90, 90, 90, 89, 89, 89, 89, 89, 89, 88, 88, 88, 88, 88, 88, 87, 88, 88, 88,
  88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 88, 89,
  89, 89, 89, 89, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89, 89, 89, 88,
  88, 88, 88, 88, 88, 88, 88, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87,
  88, 88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89, 89, 88, 88, 88,
  88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89, 89, 89, 89, 89, 88,
  88, 88, 87, 87, 87, 87, 86, 86, 86, 86, 86, 86, 87, 87, 87, 87, 87, 87, 87,
  88, 88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89, 89, 88, 88, 88,
  88, 88, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87,
  89, 89, 91, 94, 94, 95, 96, 96, 96, 97, 97, 96, 96, 96, 96, 95, 95, 94, 93,
  93, 92, 92, 91, 91, 90, 89, 89, 88, 86, 86, 85, 83, 83, 81, 80, 80, 80, 79,
  79, 79, 78, 78, 79, 81, 82, 82, 85, 89, 89, 91, 93, 93, 94, 95, 95, 95, 95,
  95, 95, 95, 95, 95, 94, 94, 94, 94, 93, 93, 93, 92, 92, 91, 91, 91, 90, 90,
  90, 88, 87, 87, 86, 85, 85, 84, 84, 84, 83, 84, 84, 84, 85, 86, 86, 87, 87,
  87, 88, 88, 88, 89, 90, 90, 90, 91, 91, 92, 92, 92, 93, 94, 94, 94, 95, 95,
  95, 95, 94, 94, 94, 93, 93, 93, 92, 92, 92, 91, 91, 90, 89, 89, 87, 86, 85,
  85, 84, 83, 83, 82, 82, 82, 81, 81, 81, 81, 81, 81, 82, 85, 85, 86, 89, 89,
  91, 92, 93, 93, 93, 94, 94, 94, 94, 94, 94, 94, 94, 94, 93, 93, 93, 92, 92,
  92, 91, 91, 91, 90, 89, 89, 88, 88, 88, 87, 87, 87, 86, 86, 86, 85, 85, 85,
  85, 85, 85, 86, 87, 87, 87, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 89, 89,
  90, 90, 90, 90, 91, 91, 92, 93, 93, 94, 94, 95, 95, 95, 96, 96, 96, 95, 95,
  95, 94, 94, 93, 93, 93, 92, 90, 90, 89, 87, 87, 87, 85, 83, 83, 82, 81, 81,
  81, 80, 80, 81, 81, 81, 81, 81, 81, 81, 81, 81, 81, 81, 81, 83, 86, 88, 88,
  90, 91, 91, 91, 92, 92, 93, 93, 93, 94, 95, 95, 95, 96, 96, 96, 96, 96, 96,
  96, 95, 95, 95, 95, 95, 94, 93, 93, 92, 92, 92, 91, 90, 90, 90, 90, 90, 91,
  93, 93, 94, 94, 94, 94, 95, 94, 94, 94, 94, 94, 94, 93, 93, 93, 93, 93, 93,
  92, 92, 92, 92, 92, 91, 91, 91, 91, 91, 91, 91, 91, 90, 90, 90, 90, 90, 90,
  90, 90, 89, 89, 89, 89, 89, 89, 89, 89, 89, 89, 90, 90, 90, 90, 91, 91, 92,
  93, 93, 93, 94, 94, 94, 94, 94, 94, 94, 94, 94, 95, 95, 95, 95, 95, 95, 95,
  95, 95, 94, 93, 93, 93, 93, 93, 92, 92, 92, 91, 91, 91, 91, 90, 90, 90, 89,
  89, 89, 88, 88, 88, 88, 88, 88, 88, 88, 88, 89, 89, 89, 89, 90, 90, 90, 90,
  90, 90, 90, 90, 90, 90, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91,
  91, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 91, 92, 92, 93, 93,
  93, 93, 94, 94, 94, 93, 93, 93, 93, 93, 93, 92, 92, 92, 91, 91, 91, 90, 90,
  90, 89, 88, 88, 87, 87, 87, 86, 86, 85, 85, 85, 86, 86, 86, 87, 87, 88, 88,
  88, 89, 90, 90, 90, 91, 91, 91, 91, 91, 91, 91, 91, 91, 92, 92, 92, 93, 93,
  93, 93, 93, 93, 93, 92, 92, 92, 91, 91, 90, 90, 90, 89, 88, 87, 87, 87, 86,
  86, 86, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 86, 86, 86, 86, 87, 88,
  88, 88, 89, 89, 90, 91, 91, 92, 93, 93, 93, 94, 94, 94, 94, 94, 94, 94, 94,
  94, 93, 93, 93, 92, 92, 92, 91, 90, 90, 90, 89, 89, 88, 88, 88, 87, 87, 87,
  87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 87, 88, 88, 88, 90, 90, 91, 93, 93,
  93, 93, 93, 94, 93, 93, 93, 93, 93, 93, 92, 92, 92, 91, 91, 91, 90, 90, 90,
  89, 89, 89, 88, 87, 87, 87, 87, 87, 86, 87, 87, 87, 87, 87, 87, 87, 87, 87,
  88, 88, 88, 88, 88, 88, 88, 89,
];
const trails = [
  data,
  [],
  [3, 3, 3],
  [100, 99, 100, 96, 100, 92, 100, 88, 100, 84, 100, 75],
];
function histogram(values) {
  const peaks = values.filter((v, i) => !i || v > values[i - 1]);
  const lows = values.filter(
    (v, i) => i === values.length - 1 || v < values[i + 1]
  );
  const changes = peaks
    .map((v, i) => (100 * (v - lows[i])) / v)
    .filter((v) => v > 0);
  const edges = [0, 4, 8, 12, 16, 25, Infinity];
  return edges
    .slice(1)
    .map((right, i) => changes.filter((v) => v >= edges[i] && v < right).length)
    .join(' ');
}
const declines = {
  pageid: 20632,
  revision: 420814,
  name: 'declines',
  inputs: trails.map((v) => [v]),
  expected: trails.map(histogram),
  javascript: `function declines(values) {
  const edges = [4, 8, 12, 16, 25];
  const n = 6;
  const a = new Array(n).fill(0);
  let i = 0;
  while (i + 1 < values.length) {
    let j = i;
    while (j + 1 < values.length && values[j + 1] <= values[j]) {
      j++;
    }
    const drop = 100 * (values[i] - values[j]);
    if (drop > 0) {
      let group = 0;
      while (group < 5 && drop >= edges[group] * values[i]) {
        group++;
      }
      a[group] += 1;
    }
    i = j + 1;
  }
${show.javascript}
}`,
  python: `def declines(values):
    n = 6
    a = [0] * n
    bounds = [4, 8, 12, 16, 25]
    start = 0
    for i in range(1, len(values) + 1):
        if i == len(values) or values[i] > values[i - 1]:
            peak = values[start]
            change = peak - values[i - 1]
            if change > 0:
                group = 0
                for j in range(5):
                    if change * 100 >= bounds[j] * peak:
                        group += 1
                a[group] += 1
            start = i
${show.python}`,
  go: `func declines(values []int) string {
    n := 6
    a := make([]int, n)
    limits := []int{4, 8, 12, 16, 25}
    start := 0
    for pos := 1; pos <= len(values); pos++ {
        if pos == len(values) || values[pos] > values[pos - 1] {
            diff := values[start] - values[pos - 1]
            if diff > 0 {
                group := 5
                for group > 0 && limits[group - 1] * values[start] > 100 * diff {
                    group--
                }
                a[group] += 1
            }
            start = pos
        }
    }
${show.go}
}`,
  rust: `fn declines(values: Vec<i64>) -> String {
    let n = 6;
    let mut a = vec![0; n as usize];
    let limits = vec![4, 8, 12, 16, 25];
    let len = values.len() as i64;
    let mut i = 0;
    while i < len {
        let peak = values[i as usize];
        i += 1;
        while i < len && values[i as usize] <= values[(i - 1) as usize] {
            i += 1;
        }
        let drop = peak - values[(i - 1) as usize];
        if drop > 0 {
            let mut group = 0;
            while group < 5 && limits[group as usize] * peak <= 100 * drop {
                group += 1;
            }
            a[group as usize] += 1;
        }
    }
${show.rust}
}`,
};
export const arraySorts = [heap, merge, disjoint, declines];
