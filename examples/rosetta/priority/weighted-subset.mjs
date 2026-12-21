// Page 8305 asks for any non-empty witness, in human-readable form.
// The first witness for a total wins. Store whole paths in the oracle,
// but only the last word for each total in the four programs.
const table = [
  ['alliance', -624],
  ['archbishop', -915],
  ['balm', 397],
  ['bonnet', 452],
  ['brute', 870],
  ['centipede', -658],
  ['cobol', 362],
  ['covariate', 590],
  ['departure', 952],
  ['deploy', 44],
  ['diophantine', 645],
  ['efferent', 54],
  ['elysee', -326],
  ['eradicate', 376],
  ['escritoire', 856],
  ['exorcism', -983],
  ['fiat', 170],
  ['filmy', -874],
  ['flatworm', 503],
  ['gestapo', 915],
  ['infra', -847],
  ['isis', -982],
  ['lindholm', 999],
  ['markham', 475],
  ['mincemeat', -880],
  ['moresby', 756],
  ['mycenae', 183],
  ['plugging', -266],
  ['smokescreen', 423],
  ['speakeasy', -745],
  ['vein', 813],
];
const inputs = [
  [table.map(([word]) => word), table.map(([, weight]) => weight)],
  [
    ['unit', 'second', 'debit'],
    [1, 1, -2],
  ],
  [
    ['loss', 'another', 'gain'],
    [-1, -1, 2],
  ],
  [
    ['small', 'large'],
    [1, -2],
  ],
  [
    ['a', 'b', 'c'],
    [-2, 1, -1],
  ],
  [['nil'], [0]],
  [
    ['bottom', 'top'],
    [-1000, 1000],
  ],
];
function witness(words, weights) {
  const sums = new Map([[0, []]]);
  for (const [i, weight] of weights.entries()) {
    for (const [total, path] of [...sums]) {
      const next = total + weight;
      if (next === 0) {
        return [words[i], ...path].join(' ');
      }
      if (!sums.has(next)) {
        sums.set(next, [words[i], ...path]);
      }
    }
  }
  return 'none';
}

export const weightedSubset = {
  pageid: 8305,
  revision: 420901,
  name: 'subset',
  textLists: [0],
  inputs,
  expected: inputs.map(([words, weights]) => witness(words, weights)),
  javascript: `function subset(words, weights) {
  const mid = 1000 * weights.length;
  const prev = new Array(2 * mid + 1).fill(0);
  let low = mid;
  let high = mid;
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    let step = -1;
    let s = high;
    if (w < 0) {
      step = 1;
      s = low;
    }
    while (s >= low && s <= high) {
      if ((s === mid || prev[s] !== 0) && prev[s + w] === 0) prev[s + w] = i + 1;
      s += step;
    }
    if (prev[mid] !== 0) {
      let out = "";
      let k = mid;
      while (k !== mid || out === "") {
        const j = prev[k] - 1;
        if (out !== "") out += " ";
        out += words[j];
        k -= weights[j];
      }
      return out;
    }
    if (w < 0) {
      low += w;
    } else {
      high += w;
    }
  }
  return "none";
}`,
  python: `def subset(words, weights):
    mid = 1000 * len(weights)
    size = 2 * mid + 1
    last = [0] * size
    reached = [0] * size
    reached[0] = mid
    count = 1
    for i in range(len(weights)):
        end = count
        for j in range(end):
            total = reached[j] + weights[i]
            if last[total] == 0:
                last[total] = i + 1
                if total == mid:
                    out = ""
                    while total != mid or out == "":
                        if out != "":
                            out += " "
                        idx = last[total] - 1
                        out += words[idx]
                        total -= weights[idx]
                    return out
                reached[count] = total
                count += 1
    return "none"`,
  go: `func subset(words []string, weights []int) string {
    zero := len(weights) * 1000
    prev := make([]int, zero * 2 + 1)
    lo := zero
    hi := zero
    for i := 0; i < len(weights); i++ {
        w := weights[i]
        if w < 0 {
            for s := lo; s <= hi; s++ {
                if (s == zero || prev[s] > 0) && prev[s + w] == 0 {
                    prev[s + w] = i + 1
                }
            }
            lo += w
        } else {
            s := hi
            for s >= lo {
                if (s == zero || prev[s] > 0) && prev[s + w] == 0 {
                    prev[s + w] = i + 1
                }
                s--
            }
            hi += w
        }
        if prev[zero] > 0 {
            result := ""
            cur := zero
            for result == "" || cur != zero {
                n := prev[cur] - 1
                if result != "" {
                    result += " "
                }
                result += words[n]
                cur -= weights[n]
            }
            return result
        }
    }
    return "none"
}`,
  rust: `fn subset(words: Vec<String>, weights: Vec<i64>) -> String {
    let zero = 1000 * weights.len() as i64;
    let size = zero * 2 + 1;
    let mut last = vec![0; size as usize];
    let mut reached = vec![0; size as usize];
    let mut len = 1;
    for i in 0..weights.len() as i64 {
        let end = len;
        for j in 0..end {
            let sum = reached[j as usize] + weights[i as usize];
            let slot = zero + sum;
            if last[slot as usize] == 0 {
                last[slot as usize] = i + 1;
                if sum == 0 {
                    let mut out = String::new();
                    let mut at = zero;
                    while out == "" || at != zero {
                        let k = last[at as usize] - 1;
                        if out != "" {
                            out.push_str(" ");
                        }
                        out.push_str(&words[k as usize]);
                        at -= weights[k as usize];
                    }
                    return out;
                }
                reached[len as usize] = sum;
                len += 1;
            }
        }
    }
    String::from("none")
}`,
};
