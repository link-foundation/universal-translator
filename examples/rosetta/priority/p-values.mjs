import assert from 'node:assert/strict';
import { fixedDisplay } from './matrix-output.mjs';

// The 50 measurements in revision 414377, in the published order.
const values = [
  4.533744e-1, 7.296024e-1, 9.936026e-2, 9.079658e-2, 1.801962e-1, 8.752257e-1,
  2.922222e-1, 9.115421e-1, 4.355806e-1, 5.324867e-1, 4.926798e-1, 5.802978e-1,
  3.485442e-1, 7.88313e-1, 2.729308e-1, 8.502518e-1, 4.268138e-1, 6.442008e-1,
  3.030266e-1, 5.001555e-2, 3.19481e-1, 7.892933e-1, 9.991834e-1, 1.745691e-1,
  9.037516e-1, 1.198578e-1, 3.966083e-1, 1.403837e-2, 7.328671e-1, 6.793476e-2,
  4.04073e-3, 3.033349e-4, 1.125147e-2, 2.375072e-2, 5.818542e-4, 3.075482e-4,
  8.251272e-3, 1.356534e-3, 1.360696e-2, 3.764588e-4, 1.801145e-5, 2.504456e-7,
  3.310253e-2, 9.427839e-3, 8.791153e-4, 2.177831e-4, 9.693054e-4, 6.61025e-5,
  2.900813e-2, 5.73549e-3,
];
assert.equal(values.length, 50);
const samples = [values, [0.5], [0.2, 0, 0.1, 0.2, 1, 0.6], [1, 1, 1]];

// Sort the original indices by decreasing p and apply a cumulative minimum.
// The four programs instead compare the thresholds of every distinct value.
function adjusted(ps) {
  const order = ps.map((_, i) => i).sort((a, b) => ps[b] - ps[a]);
  const result = [];
  let upper = 1;
  for (const [k, i] of order.entries()) {
    upper = Math.min(upper, (ps.length * ps[i]) / (ps.length - k));
    assert(upper >= ps[i] - 1e-14);
    result[i] = upper.toFixed(12);
  }
  return result.join(' ');
}

const precise = fixedDisplay(12);

export const pValues = {
  pageid: 11801,
  revision: 414377,
  name: 'adjust',
  inputs: samples.map((ps) => [ps]),
  expected: samples.map(adjusted),
  realLists: true,
  javascript: `${precise.javascript}

function adjust(ps) {
  const n = ps.length;
  const result = new Array(n).fill(0.0);
  let total = 0.0;
  for (let i=0; i<n; i++) {
    total += 1.0;
    result[i] = 1.0;
  }
  for (const threshold of ps) {
    let count = 0.0;
    for (const p of ps) {
      if (p <= threshold) count += 1.0;
    }
    const candidate = threshold*total/count;
    for (let i=0; i<n; i++) {
      if (ps[i] <= threshold && candidate < result[i]) result[i] = candidate;
    }
  }
  return display(result, n);
}`,
  python: `${precise.python}

def adjust(data):
    size = len(data)
    scores = [0.0]*size
    output = [0.0]*size
    number = 0.0
    for i in range(size):
        number += 1.0
        output[i] = 1.0
    for i in range(size):
        rank = 0.0
        for other in data:
            if other <= data[i]:
                rank += 1.0
        scores[i] = data[i]*number/rank
    for k in range(size):
        for j in range(size):
            if data[j] >= data[k] and scores[j] < output[k]:
                output[k] = scores[j]
    return display(output,size)`,
  go: `${precise.go}

func adjust(p []float64) string {
    length := len(p)
    counts := make([]float64, length)
    corrected := make([]float64, length)
    size := 0.0
    for i:=0; i<length; i++ {
        size += 1.0
        for j:=0; j<length; j++ {
            if p[j] <= p[i] {
                counts[i] += 1.0
            }
        }
    }
    for i:=0; i<length; i++ {
        limit := 1.0
        for j:=0; j<length; j++ {
            if p[j] >= p[i] {
                value := p[j]*size/counts[j]
                if value < limit {
                    limit = value
                }
            }
        }
        corrected[i] = limit
    }
    return display(corrected,length)
}`,
  rust: `${precise.rust}

fn adjust(observed: Vec<f64>) -> String {
    let len = observed.len() as i64;
    let mut m = 0.0;
    let mut output = vec![0.0; len as usize];
    for index in 0..len {
        m += 1.0;
        output[index as usize] = 1.0;
    }
    for i in 0..len {
        let bound = observed[i as usize];
        let mut rank = m;
        for j in 0..len {
            if observed[j as usize] > bound {
                rank -= 1.0;
            }
        }
        let scaled = m*bound/rank;
        for k in 0..len {
            if observed[k as usize] <= bound && scaled < output[k as usize] {
                output[k as usize] = scaled;
            }
        }
    }
    return display(output,len);
}`,
};
