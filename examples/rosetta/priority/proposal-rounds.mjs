// The first ten rows list proposers and the next ten list recipients.
// Each row lists the opposite side by decreasing preference.
const rows = `abe abi eve cath ivy jan dee fay bea hope gay
bob cath hope abi dee eve fay bea jan ivy gay
col hope eve abi dee bea fay ivy gay cath jan
dan ivy fay dee gay hope eve jan bea cath abi
ed jan dee bea cath fay eve abi ivy hope gay
fred bea abi dee gay eve ivy cath jan hope fay
gav gay eve ivy bea cath abi dee hope jan fay
hal abi eve hope fay ivy cath jan bea gay dee
ian hope cath dee gay bea abi fay ivy jan eve
jon abi fay jan gay eve bea dee cath ivy hope
abi bob fred jon gav ian abe dan ed col hal
bea bob abe col fred gav dan ian ed jon hal
cath fred bob ed gav hal col ian abe dan jon
dee fred jon col abe ian hal gav dan bob ed
eve jon hal fred dan abe gav col ed ian bob
fay bob abe ed ian jon dan fred gav col hal
gay jon gav hal fred bob abe col ed dan ian
hope gav jon bob abe ian dan hal ed col fred
ivy ian col hal gav fred bob abe ed jon dan
jan ed hal gav abe bob jon col ian fred dan`
  .split('\n')
  .map((row) => row.split(' '));
const men = rows.slice(0, 10).map(([name]) => name);
const women = rows.slice(10).map(([name]) => name);
const choices = rows.flatMap(([, ...names], i) =>
  names.map((name) => (i < 10 ? women : men).indexOf(name))
);
// Verify a matching certificate by enumerating every possible blocking pair,
// independently of how the deferred-acceptance solver schedules its proposals.
const certificate = [
  'jon',
  'fred',
  'bob',
  'col',
  'hal',
  'dan',
  'gav',
  'ian',
  'abe',
  'ed',
].map((name) => men.indexOf(name));
const cases = [
  [choices, certificate, 0, 0],
  [choices, certificate, 0, 1],
  [choices, certificate, 4, 9],
  [[1, 0, 1, 0, 0, 1, 1, 0], [0, 1], 0, 0],
  [[0, 1, 1, 0, 0, 1, 1, 0], [0, 1], 0, 1],
];
function verify([table, matches, left, right]) {
  const n = matches.length;
  const rank = Array.from({ length: 2 * n }, (_, i) =>
    table.slice(i * n, (i + 1) * n)
  );
  const partners = matches.slice();
  [partners[left], partners[right]] = [partners[right], partners[left]];
  let blocks = 0;
  for (let w = 0; w < n; w++) {
    for (const m of rank[n + w]) {
      if (m === partners[w]) {
        break;
      }
      if (rank[m].indexOf(w) < rank[m].indexOf(partners.indexOf(m))) {
        blocks++;
      }
    }
  }
  if ((left === right) !== (blocks === 0)) {
    throw new Error('Bad stability certificate');
  }
  return `${partners.join(' ')}:${blocks}`;
}
const marriage = {
  pageid: 5428,
  revision: 419370,
  name: 'propose',
  inputs: cases.map(([table, matches, left, right]) => [
    table,
    matches.length,
    left,
    right,
  ]),
  expected: cases.map(verify),
  javascript: `function propose(prefs, size, left, right) {
  const tried = new Array(size).fill(0);
  const partner = new Array(size).fill(0);
  const rank = new Array(size * size).fill(0);
  for (let i = 0; i < size; i++) {
    partner[i] = -1;
    for (let j = 0; j < size; j++) {
      rank[i * size + prefs[(size + i) * size + j]] = j;
    }
  }
  for (let start = 0; start < size; start++) {
    let candidate = start;
    while (candidate >= 0) {
      const w = prefs[candidate * size + tried[candidate]];
      tried[candidate]++;
      const previous = partner[w];
      if (previous < 0 || rank[w * size + candidate] < rank[w * size + previous]) {
        partner[w] = candidate;
        candidate = previous;
      }
    }
  }
  const temp = partner[left];
  partner[left] = partner[right];
  partner[right] = temp;
  let blocks = 0;
  let out = "";
  for (let a = 0; a < size; a++) {
    const m = partner[a];
    if (a > 0) {
      out += " ";
    }
    out = \`\${out}\${m}\`;
    let k = 0;
    while (prefs[m * size + k] !== a) {
      const better = prefs[m * size + k];
      if (rank[better * size + m] < rank[better * size + partner[better]]) {
        blocks++;
      }
      k++;
    }
  }
  return \`\${out}:\${blocks}\`;
}`,
  python: `def propose(prefs, size, left, right):
    tried = [0] * size
    partner = [0] * size
    rank = [0] * (size * size)
    for i in range(size):
        partner[i] = -1
        for j in range(size):
            rank[i * size + prefs[(size + i) * size + j]] = j
    for start in range(size):
        candidate = start
        while candidate >= 0:
            w = prefs[candidate * size + tried[candidate]]
            tried[candidate] += 1
            previous = partner[w]
            if previous < 0 or rank[w * size + candidate] < rank[w * size + previous]:
                partner[w] = candidate
                candidate = previous
    temp = partner[left]
    partner[left] = partner[right]
    partner[right] = temp
    blocks = 0
    out = ""
    for a in range(size):
        m = partner[a]
        if a > 0:
            out += " "
        out = f"{out}{m}"
        k = 0
        while prefs[m * size + k] != a:
            better = prefs[m * size + k]
            if rank[better * size + m] < rank[better * size + partner[better]]:
                blocks += 1
            k += 1
    return f"{out}:{blocks}"`,
  go: `func propose(prefs []int, size int, left int, right int) string {
  tried := make([]int, size)
  partner := make([]int, size)
  rank := make([]int, size * size)
  for i := 0; i < size; i++ {
    partner[i] = -1
    for j := 0; j < size; j++ {
      rank[i * size + prefs[(size + i) * size + j]] = j
    }
  }
  for start := 0; start < size; start++ {
    candidate := start
    for candidate >= 0 {
      w := prefs[candidate * size + tried[candidate]]
      tried[candidate]++
      previous := partner[w]
      if previous < 0 || rank[w * size + candidate] < rank[w * size + previous] {
        partner[w] = candidate
        candidate = previous
      }
    }
  }
  temp := partner[left]
  partner[left] = partner[right]
  partner[right] = temp
  blocks := 0
  out := ""
  for a := 0; a < size; a++ {
    m := partner[a]
    if a > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, m)
    k := 0
    for prefs[m * size + k] != a {
      better := prefs[m * size + k]
      if rank[better * size + m] < rank[better * size + partner[better]] {
        blocks++
      }
      k++
    }
  }
  return fmt.Sprintf("%v:%v", out, blocks)
}`,
  rust: `fn propose(prefs: Vec<i64>, size: i64, left: i64, right: i64) -> String {
  let mut tried = vec![0; size as usize];
  let mut partner = vec![0; size as usize];
  let mut rank = vec![0; (size * size) as usize];
  for i in 0..size {
    partner[i as usize] = -1;
    for j in 0..size {
      rank[(i * size + prefs[((size + i) * size + j) as usize]) as usize] = j;
    }
  }
  for start in 0..size {
    let mut candidate = start;
    while candidate >= 0 {
      let w = prefs[(candidate * size + tried[candidate as usize]) as usize];
      tried[candidate as usize] += 1;
      let previous = partner[w as usize];
      if previous < 0 || rank[(w * size + candidate) as usize] < rank[(w * size + previous) as usize] {
        partner[w as usize] = candidate;
        candidate = previous;
      }
    }
  }
  let temp = partner[left as usize];
  partner[left as usize] = partner[right as usize];
  partner[right as usize] = temp;
  let mut blocks = 0;
  let mut out = String::new();
  for a in 0..size {
    let m = partner[a as usize];
    if a > 0 {
      out.push_str(" ");
    }
    out = format!("{}{}", out, m);
    let mut k = 0;
    while prefs[(m * size + k) as usize] != a {
      let better = prefs[(m * size + k) as usize];
      if rank[(better * size + m) as usize] < rank[(better * size + partner[better as usize]) as usize] {
        blocks += 1;
      }
      k += 1;
    }
  }
  return format!("{}:{}", out, blocks);
}`,
};
export const proposalRounds = [marriage];
