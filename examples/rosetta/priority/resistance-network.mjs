import { withText } from './strings.mjs';
import { display } from './matrix-output.mjs';

// Each edge joins a pair of nodes. Emit horizontal edges, then vertical.
function mesh(width) {
  const edges = [];
  for (let k = 0; k < width * width; k++) {
    if ((k + 1) % width) {
      edges.push(`${k} ${k + 1} 1`);
    }
  }
  for (let k = 0; k < width; k++) {
    for (let i = k; i + width < width * width; i += width) {
      edges.push(`${i} ${i + width} 1`);
    }
  }
  return edges.join('|');
}

// Eliminate internal nodes in the conductance matrix by the star-mesh
// transform. Leave the two terminals, even when they are disconnected.
export const resistanceNetwork = withText({
  pageid: 12288,
  revision: 420883,
  inputs: [
    [9, 0, 8, mesh(3)],
    [16, 0, 15, mesh(4)],
    [7, 0, 1, '0 2 6|2 3 4|3 4 10|4 5 2|5 6 8|6 1 4|3 5 6|3 6 6|3 1 8|2 1 8'],
    [4, 0, 3, '0 1 150|0 2 50|1 3 300|2 3 250'],
    [3, 2, 0, '0 1 1.5|0 1 3|1 2 0.25'],
    [4, 1, 1, '0 1 12'],
    [4, 3, 1, '0 1 2|2 3 2'],
    [5, 0, 3, '0 1 1|0 2 1|1 3 1|2 3 1|1 2 5'],
  ],
  expected: [
    '1.50000',
    (13 / 7).toFixed(5),
    '10.00000',
    '180.00000',
    '1.25000',
    '0.00000',
    'open',
    '1.00000',
  ],
  name: 'network',
  javascript: `${display.javascript}

function network(n, source, sink, text) {
  if (source === sink) {
    return "0.00000";
  }
  const g = new Array(n*n).fill(0.0);
  let pos = 0;
  while (pos < ut_scalar_length(text)) {
    let edge = 0;
    for (let field = 0; field < 2; field++) {
      let node = 0;
      while (ut_scalar_at(text,pos) !== " ") {
        let digit = 0;
        while (ut_scalar_at("0123456789",digit) !== ut_scalar_at(text,pos)) {
          digit++;
        }
        node = node*10 + digit;
        pos++;
      }
      edge = edge*n + node;
      pos++;
    }
    let value = 0.0;
    let scale = 1.0;
    let decimal = 0;
    while (pos < ut_scalar_length(text) && ut_scalar_at(text,pos) !== "|") {
      const c = ut_scalar_at(text,pos);
      if (c === ".") {
        decimal = 1;
      } else {
        value *= 10.0;
        let k = 0;
        while (ut_scalar_at("0123456789",k) !== c) {
          value += 1.0;
          k++;
        }
        if (decimal === 1) {
          scale *= 10.0;
        }
      }
      pos++;
    }
    pos++;
    const opposite = (edge % n)*n + Math.floor(edge / n);
    if (edge !== opposite) {
      g[edge] += scale / value;
      g[opposite] += scale / value;
    }
  }
  for (let x = 0; x < n; x++) {
    if (x !== source && x !== sink) {
      let sum = 0.0;
      for (let u = 0; u < n; u++) {
        sum += g[x*n+u];
      }
      if (sum > 0.0) {
        for (let a = 0; a < n; a++) {
          for (let b = a+1; b < n; b++) {
            const add = g[a*n+x] * g[x*n+b] / sum;
            g[a*n+b] += add;
            g[b*n+a] += add;
          }
        }
        for (let m = 0; m < n; m++) {
          g[x*n+m] = 0.0;
          g[m*n+x] = 0.0;
        }
      }
    }
  }
  const conductance = g[source*n+sink];
  if (conductance === 0.0) {
    return "open";
  }
  return display([1.0 / conductance],1);
}`,
  python: `${display.python}

def network(count, a, b, description):
    if a == b:
        return "0.00000"
    weights = [0.0] * (count * count)
    cursor = 0
    size = ut_scalar_length(description)
    while cursor < size:
        ends = [0, 0]
        for field in range(2):
            while ut_scalar_at(description,cursor) != " ":
                character = ut_scalar_at(description,cursor)
                d = 9
                while ut_scalar_at("0123456789",d) != character:
                    d -= 1
                ends[field] = 10*ends[field]+d
                cursor += 1
            cursor += 1
        limit = cursor
        while limit < size and ut_scalar_at(description,limit) != "|":
            limit += 1
        ohms = 0.0
        unit = 1.0
        divisor = 1.0
        idx = limit
        while idx > cursor:
            idx -= 1
            char = ut_scalar_at(description,idx)
            if char == ".":
                divisor = unit
            else:
                number = 0
                while ut_scalar_at("0123456789",number) != char:
                    ohms += unit
                    number += 1
                unit *= 10.0
        cursor = limit+1
        if ends[0] != ends[1]:
            weights[count*ends[0]+ends[1]] += divisor / ohms
            weights[count*ends[1]+ends[0]] += divisor / ohms
    k = count
    while k > 0:
        k -= 1
        if k != a and k != b:
            total = 0.0
            for node in range(count):
                total += weights[k*count+node]
            if total > 0.0:
                for i in range(count):
                    ratio = weights[i*count+k] / total
                    for j in range(count):
                        if i != j:
                            weights[i*count+j] += ratio * weights[k*count+j]
                for pos in range(count):
                    weights[pos*count+k] = 0.0
                    weights[k*count+pos] = 0.0
    response = weights[a*count+b]
    if response == 0.0:
        return "open"
    return display([1.0 / response],1)`,
  go: `${display.go}

func network(nodes int, a int, b int, edges string) string {
    if a == b {
        return "0.00000"
    }
    links := make([]float64, nodes*nodes)
    pos := 0
    size := ut_scalar_length(edges)
    for pos < size {
        pair := make([]int, 2)
        for side := 0; side < 2; side++ {
            for ut_scalar_at(edges,pos) != " " {
                next := ut_scalar_at(edges,pos)
                digit := 0
                for ut_scalar_at("0123456789",digit) != next {
                    digit++
                }
                pair[side] = pair[side]*10+digit
                pos++
            }
            pos++
        }
        resistance := 0.0
        unit := 1.0
        for pos < size && ut_scalar_at(edges,pos) != "|" {
            symbol := ut_scalar_at(edges,pos)
            if symbol == "." {
                unit = 0.1
            } else {
                if unit == 1.0 {
                    resistance *= 10.0
                }
                d := 0
                for ut_scalar_at("0123456789",d) != symbol {
                    resistance += unit
                    d++
                }
                if unit < 1.0 {
                    unit *= 0.1
                }
            }
            pos++
        }
        pos++
        u := pair[0]
        v := pair[1]
        if u != v {
            links[u*nodes+v] += 1.0 / resistance
            links[v*nodes+u] += 1.0 / resistance
        }
    }
    for k := 0; k < nodes; k++ {
        if k != a && k != b {
            sum := 0.0
            for m := 0; m < nodes; m++ {
                sum += links[k*nodes+m]
            }
            if sum > 0.0 {
                for i := 0; i < nodes; i++ {
                    for j := 0; j < i; j++ {
                        gain := links[i*nodes+k]*links[j*nodes+k] / sum
                        links[i*nodes+j] += gain
                        links[j*nodes+i] += gain
                    }
                }
            }
            for z := 0; z < nodes; z++ {
                links[z*nodes+k] = 0.0
                links[k*nodes+z] = 0.0
            }
        }
    }
    result := links[a*nodes+b]
    if result == 0.0 {
        return "open"
    }
    return display([]float64{1.0 / result},1)
}`,
  rust: `${display.rust}

fn network(n: i64, left: i64, right: i64, edges: &str) -> String {
    if left == right {
        return "0.00000".to_string();
    }
    let mut matrix = vec![0.0; (n*n) as usize];
    let length = ut_scalar_length(edges);
    let mut start = 0;
    while start < length {
        let mut endpoints = vec![0; 2];
        for k in 0..2 {
            let mut vertex = 0;
            while ut_scalar_at(edges,start) != " " {
                let key = ut_scalar_at(edges,start);
                let mut digit = 0;
                while ut_scalar_at("0123456789",digit) != key {
                    digit += 1;
                }
                vertex = vertex*10 + digit;
                start += 1;
            }
            endpoints[k as usize] = vertex;
            start += 1;
        }
        let mut value = 0.0;
        let mut decimal = 0;
        let mut factor = 1.0;
        while start < length && ut_scalar_at(edges,start) != "|" {
            let token = ut_scalar_at(edges,start);
            if token == "." {
                decimal = 1;
            } else {
                let mut count = 0;
                let mut amount = 0.0;
                while ut_scalar_at("0123456789",count) != token {
                    amount += 1.0;
                    count += 1;
                }
                value = value*10.0 + amount;
                if decimal == 1 {
                    factor *= 10.0;
                }
            }
            start += 1;
        }
        start += 1;
        let a = endpoints[0];
        let b = endpoints[1];
        if a != b {
            let weight = factor / value;
            matrix[(a*n+b) as usize] += weight;
            matrix[(b*n+a) as usize] += weight;
        }
    }
    for pivot in 0..n {
        if pivot != left && pivot != right {
            let base = pivot*n;
            let mut degree = 0.0;
            for x in 0..n {
                degree += matrix[(base+x) as usize];
            }
            if degree > 0.0 {
                for row in 0..n {
                    let ratio = matrix[(base+row) as usize] / degree;
                    for col in 0..row {
                        let extra = matrix[(base+col) as usize]*ratio;
                        matrix[(row*n+col) as usize] += extra;
                        matrix[(col*n+row) as usize] += extra;
                    }
                }
                for v in 0..n {
                    matrix[(base+v) as usize] = 0.0;
                    matrix[(v*n+pivot) as usize] = 0.0;
                }
            }
        }
    }
    let final_weight = matrix[(left*n+right) as usize];
    if final_weight == 0.0 {
        return "open".to_string();
    }
    return display(vec![1.0 / final_weight],1);
}`,
});
