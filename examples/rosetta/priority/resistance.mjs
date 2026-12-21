import { display } from './matrix-output.mjs';

// Positive numbers are resistor values. The RPN operators are zero for
// series and minus one for parallel. The second array holds the supply.
// The oracle consumes the expression from the right and uses current
// division. The four stack implementations propagate voltage instead.
const series = 0;
const parallel = -1;
const inputs = [
  [
    [
      10,
      2,
      series,
      6,
      parallel,
      8,
      series,
      6,
      parallel,
      4,
      series,
      8,
      parallel,
      4,
      series,
      8,
      parallel,
      6,
      series,
    ],
    [18],
  ],
  [[2, 4, series, 6, 3, parallel, parallel], [12]],
  [[1.5, 0.5, series, 2, parallel], [0]],
  [[4], [9]],
];
const heading = 'Ohm Volt Ampere Watt Network tree';
function expected([tokens, [supply]]) {
  let index = tokens.length;
  function parse() {
    const token = tokens[--index];
    if (token > 0) {
      return { r: token, label: 'r' };
    }
    const b = parse();
    const a = parse();
    return token === series
      ? { r: a.r + b.r, label: '+', a, b }
      : { r: 1 / (1 / a.r + 1 / b.r), label: '*', a, b };
  }
  const root = parse();
  const lines = [heading];
  function visit({ r, label, a, b }, current, prefix) {
    const v = current * r;
    const values = [r, v, current, current * v].map((x) => x.toFixed(3));
    lines.push([...values, prefix + label].join(' '));
    if (a) {
      visit(
        a,
        label === '+' ? current : (current * b.r) / (a.r + b.r),
        `${prefix}| `
      );
      visit(
        b,
        label === '+' ? current : (current * a.r) / (a.r + b.r),
        `${prefix}| `
      );
    }
  }
  visit(root, supply / root.r, '');
  return lines.join('\n');
}

const three = (s) => s.replaceAll('100000.0', '1000.0');
export const resistance = {
  pageid: 12274,
  revision: 420454,
  name: 'circuit',
  realLists: true,
  inputs,
  expected: inputs.map(expected),
  javascript: `${three(display.javascript)}

function circuit(input, supply) {
  const size = input.length;
  const stack = new Array(size).fill(0);
  const left = new Array(size).fill(0);
  const ohm = new Array(size).fill(0.0);
  const volt = new Array(size).fill(0.0);
  const depth = new Array(size).fill(0);
  let length = 0;
  for (let k = 0; k < size; k++) {
    if (input[k] > 0.0) {
      ohm[k] = input[k];
    } else {
      length -= 2;
      left[k] = stack[length];
      const a = ohm[left[k]];
      const b = ohm[k-1];
      if (input[k] === 0.0) {
        ohm[k] = a+b;
      } else {
        ohm[k] = a*b / (a+b);
      }
    }
    stack[length] = k;
    length++;
  }
  volt[size-1] = supply[0];
  let out = "${heading}";
  while (length > 0) {
    length--;
    const i = stack[length];
    const current = volt[i] / ohm[i];
    out += "\\n" + display([ohm[i],volt[i],current,current*volt[i]],4) + " ";
    for (let d = 0; d < depth[i]; d++) {
      out += "| ";
    }
    if (input[i] > 0.0) {
      out += "r";
    } else {
      const first = left[i];
      const second = i-1;
      if (input[i] === 0.0) {
        out += "+";
        volt[first] = current*ohm[first];
        volt[second] = current*ohm[second];
      } else {
        out += "*";
        volt[first] = volt[i];
        volt[second] = volt[i];
      }
      depth[first] = depth[i]+1;
      depth[second] = depth[i]+1;
      stack[length] = second;
      stack[length+1] = first;
      length += 2;
    }
  }
  return out;
}`,
  python: `${three(display.python)}

def circuit(tokens, battery):
    count = len(tokens)
    pending = [0] * count
    child = [0] * count
    resistance = [0.0] * count
    voltage = [0.0] * count
    level = [0] * count
    top = 0
    for pos in range(count):
        resistance[pos] = tokens[pos]
        if tokens[pos] <= 0.0:
            top -= 2
            child[pos] = pending[top]
            a = resistance[child[pos]]
            b = resistance[pos-1]
            if tokens[pos] == 0.0:
                resistance[pos] = a+b
            else:
                resistance[pos] = 1.0 / (1.0 / a + 1.0 / b)
        pending[top] = pos
        top += 1
    voltage[count-1] = battery[0]
    table = "${heading}"
    while top > 0:
        top -= 1
        node = pending[top]
        u = voltage[node]
        r = resistance[node]
        amps = u / r
        table += "\\n" + display([r,u,amps,u*amps],4) + " "
        for mark in range(level[node]):
            table += "| "
        if tokens[node] > 0.0:
            table += "r"
        else:
            if tokens[node] == 0.0:
                table += "+"
            else:
                table += "*"
            sub = node-1
            for branch in range(2):
                pending[top] = sub
                top += 1
                level[sub] = level[node]+1
                voltage[sub] = u
                if tokens[node] == 0.0:
                    voltage[sub] = u*resistance[sub] / r
                sub = child[node]
    return table`,
  go: `${three(display.go)}

func circuit(postfix []float64, supply []float64) string {
    n := len(postfix)
    order := make([]int,n)
    first := make([]int,n)
    width := make([]int,n)
    values := make([]float64,n)
    volts := make([]float64,n)
    used := 0
    for i := 0; i < n; i++ {
        token := postfix[i]
        if token > 0.0 {
            values[i] = token
        } else {
            used -= 2
            first[i] = order[used]
            x := values[first[i]]
            y := values[order[used+1]]
            values[i] = x+y
            if token < 0.0 {
                values[i] = x*y / (x+y)
            }
        }
        order[used] = i
        used++
    }
    volts[n-1] = supply[0]
    result := "${heading}"
    for used > 0 {
        used--
        k := order[used]
        voltage := volts[k]
        current := voltage / values[k]
        result += "\\n" + display([]float64{values[k],voltage,current,voltage*current},4) + " "
        for j := 0; j < width[k]; j++ {
            result += "| "
        }
        if postfix[k] <= 0.0 {
            left := first[k]
            right := k-1
            if postfix[k] < 0.0 {
                result += "*"
                volts[left] = voltage
                volts[right] = voltage
            } else {
                result += "+"
                volts[left] = values[left]*current
                volts[right] = values[right]*current
            }
            width[left] = width[k]+1
            width[right] = width[k]+1
            order[used] = right
            order[used+1] = left
            used += 2
        } else {
            result += "r"
        }
    }
    return result
}`,
  rust: `${three(display.rust)}

fn circuit(nodes: Vec<f64>, source: Vec<f64>) -> String {
    let count = nodes.len() as i64;
    let mut work = vec![0; count as usize];
    let mut lhs = vec![0; count as usize];
    let mut levels = vec![0; count as usize];
    let mut ohms = vec![0.0; count as usize];
    let mut potential = vec![0.0; count as usize];
    let mut size = 0;
    for pos in 0..count {
        let op = nodes[pos as usize];
        if op > 0.0 {
            ohms[pos as usize] = op;
        } else {
            size -= 2;
            let index = work[size as usize];
            lhs[pos as usize] = index;
            let a = ohms[index as usize];
            let b = ohms[(pos-1) as usize];
            if op == 0.0 {
                ohms[pos as usize] = a+b;
            } else {
                ohms[pos as usize] = (a*b) / (a+b);
            }
        }
        work[size as usize] = pos;
        size += 1;
    }
    potential[(count-1) as usize] = source[0];
    let mut rows = String::from("${heading}");
    while size > 0 {
        size -= 1;
        let item = work[size as usize];
        let r = ohms[item as usize];
        let v = potential[item as usize];
        let current = v / r;
        let fields = display(vec![r,v,current,v*current],4);
        rows = format!("{}\\n{} ",rows,fields);
        for _indent in 0..levels[item as usize] {
            rows += "| ";
        }
        let kind = nodes[item as usize];
        if kind > 0.0 {
            rows += "r";
        } else {
            if kind == 0.0 {
                rows += "+";
            } else {
                rows += "*";
            }
            work[size as usize] = item-1;
            work[(size+1) as usize] = lhs[item as usize];
            for _step in 0..2 {
                let part = work[size as usize];
                levels[part as usize] = levels[item as usize]+1;
                if kind < 0.0 {
                    potential[part as usize] = v;
                } else {
                    potential[part as usize] = current*ohms[part as usize];
                }
                size += 1;
            }
        }
    }
    return rows;
}`,
};
