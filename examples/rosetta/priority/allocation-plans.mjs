import assert from 'node:assert/strict';

// Use the worked plan and two hand allocations. Check both margins before
// computing the bill from the assigned quantities and published rates.
const inputs = [
  [
    [50, 60, 50, 50],
    [30, 20, 70, 30, 60],
    [
      16, 16, 13, 22, 17, 14, 14, 13, 19, 15, 19, 19, 20, 23, 50, 50, 12, 50,
      15, 11,
    ],
  ],
  [
    [3, 2],
    [1, 4],
    [1, 8, 6, 2],
  ],
  [[5], [2, 3], [7, 4]],
];
const plans = [
  [
    [0, 0, 50, 0, 0],
    [30, 0, 20, 0, 10],
    [0, 20, 0, 30, 0],
    [0, 0, 0, 0, 50],
  ],
  [
    [1, 2],
    [0, 2],
  ],
  [[2, 3]],
];
const expected = plans.map((plan, index) => {
  const [supply, demand, cost] = inputs[index];
  assert.deepEqual(
    plan.map((row) => row.reduce((a, b) => a + b, 0)),
    supply
  );
  assert.deepEqual(
    demand.map((_, j) => plan.reduce((sum, row) => sum + row[j], 0)),
    demand
  );
  const total = plan.flat().reduce((sum, qty, k) => sum + qty * cost[k], 0);
  return [total, ...plan.map((row) => row.join(' '))].join('\n');
});
const vogel = {
  pageid: 9712,
  revision: 417723,
  name: 'allocate',
  inputs,
  expected,
  javascript: `function allocate(supply, demand, cost) {
  const rows = supply.length;
  const cols = demand.length;
  const plan = new Array(rows * cols).fill(0);
  let remaining = 0;
  for (let i = 0; i < rows; i++) remaining += supply[i];
  let total = 0;
  while (remaining > 0) {
    let selected = -1;
    let price = 0;
    let largest = -1;
    for (let line = 0; line < rows + cols; line++) {
      let best = -1;
      let next = -1;
      let choice = -1;
      for (let cell = 0; cell < rows * cols; cell++) {
        const row = Math.floor(cell / cols);
        const col = cell % cols;
        if (supply[row] > 0 && demand[col] > 0 && (line === col || line === cols + row)) {
          const value = cost[cell];
          if (best < 0 || value < best) {
            next = best;
            best = value;
            choice = cell;
          } else if (next < 0 || value < next) {
            next = value;
          }
        }
      }
      if (choice >= 0) {
        let penalty = best;
        if (next >= 0) penalty = next - best;
        if (penalty > largest || (penalty === largest && best < price)) {
          largest = penalty;
          price = best;
          selected = choice;
        }
      }
    }
    const r = Math.floor(selected / cols);
    const c = selected % cols;
    let qty = supply[r];
    if (demand[c] < qty) qty = demand[c];
    supply[r] -= qty;
    demand[c] -= qty;
    plan[selected] = qty;
    remaining -= qty;
    total += qty * price;
  }
  let out = \`\${total}\`;
  for (let k = 0; k < rows * cols; k++) {
    if (k % cols === 0) out += "\\n";
    else out += " ";
    const amount = plan[k];
    out = \`\${out}\${amount}\`;
  }
  return out;
}`,
  python: `def allocate(supply, demand, cost):
    rows = len(supply)
    cols = len(demand)
    plan = [0] * (rows * cols)
    remaining = 0
    for i in range(rows):
        remaining += supply[i]
    total = 0
    while remaining > 0:
        selected = -1
        price = 0
        largest = -1
        for line in range(rows + cols):
            best = -1
            second = -1
            choice = -1
            for cell in range(rows * cols):
                row = cell // cols
                col = cell % cols
                if supply[row] > 0 and demand[col] > 0 and (line == col or line == cols + row):
                    value = cost[cell]
                    if best < 0 or value < best:
                        second = best
                        best = value
                        choice = cell
                    elif second < 0 or value < second:
                        second = value
            if choice >= 0:
                penalty = best
                if second >= 0:
                    penalty = second - best
                if penalty > largest or (penalty == largest and best < price):
                    largest = penalty
                    price = best
                    selected = choice
        r = selected // cols
        c = selected % cols
        qty = supply[r]
        if demand[c] < qty:
            qty = demand[c]
        supply[r] -= qty
        demand[c] -= qty
        plan[selected] = qty
        remaining -= qty
        total += qty * price
    out = f"{total}"
    for k in range(rows * cols):
        if k % cols == 0:
            out += "\\n"
        else:
            out += " "
        amount = plan[k]
        out = f"{out}{amount}"
    return out`,
  go: `func allocate(supply []int, demand []int, cost []int) string {
  rows := len(supply)
  cols := len(demand)
  plan := make([]int, rows * cols)
  remaining := 0
  for i := 0; i < rows; i++ { remaining += supply[i] }
  total := 0
  for remaining > 0 {
    selected := -1
    price := 0
    largest := -1
    for line := 0; line < rows + cols; line++ {
      best := -1
      next := -1
      choice := -1
      for cell := 0; cell < rows * cols; cell++ {
        row := cell / cols
        col := cell % cols
        if supply[row] > 0 && demand[col] > 0 && (line == col || line == cols + row) {
          value := cost[cell]
          if best < 0 || value < best {
            next = best
            best = value
            choice = cell
          } else if next < 0 || value < next {
            next = value
          }
        }
      }
      if choice >= 0 {
        penalty := best
        if next >= 0 { penalty = next - best }
        if penalty > largest || (penalty == largest && best < price) {
          largest = penalty
          price = best
          selected = choice
        }
      }
    }
    r := selected / cols
    c := selected % cols
    qty := supply[r]
    if demand[c] < qty { qty = demand[c] }
    supply[r] -= qty
    demand[c] -= qty
    plan[selected] = qty
    remaining -= qty
    total += qty * price
  }
  out := fmt.Sprintf("%v", total)
  for k := 0; k < rows * cols; k++ {
    if k % cols == 0 { out += "\\n" } else { out += " " }
    amount := plan[k]
    out = fmt.Sprintf("%v%v", out, amount)
  }
  return out
}`,
  rust: `fn allocate(mut supply: Vec<i64>, mut demand: Vec<i64>, cost: Vec<i64>) -> String {
  let rows = supply.len() as i64;
  let cols = demand.len() as i64;
  let mut plan = vec![0; (rows * cols) as usize];
  let mut remaining = 0;
  for i in 0..rows { remaining += supply[i as usize]; }
  let mut total = 0;
  while remaining > 0 {
    let mut selected = -1;
    let mut price = 0;
    let mut largest = -1;
    for line in 0..rows + cols {
      let mut best = -1;
      let mut next = -1;
      let mut choice = -1;
      for cell in 0..rows * cols {
        let row = cell / cols;
        let col = cell % cols;
        if supply[row as usize] > 0 && demand[col as usize] > 0 && (line == col || line == cols + row) {
          let value = cost[cell as usize];
          if best < 0 || value < best {
            next = best;
            best = value;
            choice = cell;
          } else if next < 0 || value < next {
            next = value;
          }
        }
      }
      if choice >= 0 {
        let mut penalty = best;
        if next >= 0 { penalty = next - best; }
        if penalty > largest || (penalty == largest && best < price) {
          largest = penalty;
          price = best;
          selected = choice;
        }
      }
    }
    let r = selected / cols;
    let c = selected % cols;
    let mut qty = supply[r as usize];
    if demand[c as usize] < qty { qty = demand[c as usize]; }
    supply[r as usize] -= qty;
    demand[c as usize] -= qty;
    plan[selected as usize] = qty;
    remaining -= qty;
    total += qty * price;
  }
  let mut out = format!("{}", total);
  for k in 0..rows * cols {
    if k % cols == 0 { out.push_str("\\n"); } else { out.push_str(" "); }
    let amount = plan[k as usize];
    out = format!("{}{}", out, amount);
  }
  out
}`,
};
export const allocationPlans = [vogel];
