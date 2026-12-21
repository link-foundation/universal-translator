import { display, rows } from './matrix-output.mjs';

// Three-dimensional test coefficients from the Rosetta Code contributors.
// https://rosettacode.org/wiki/Deconvolution/2D%2B/Test_data?oldid=142062
const f = [
  [
    [-9, 5, -8],
    [3, 5, 1],
  ],
  [
    [-1, -7, 2],
    [-5, -6, 6],
  ],
  [
    [8, 5, 8],
    [-2, -6, -4],
  ],
];
const g = [
  [
    [54, 42, 53, -42, 85, -72],
    [45, -170, 94, -36, 48, 73],
    [-39, 65, -112, -16, -78, -72],
    [6, -11, -6, 62, 49, 8],
  ],
  [
    [-57, 49, -23, 52, -135, 66],
    [-23, 127, -58, -5, -118, 64],
    [87, -16, 121, 23, -41, -12],
    [-19, 29, 35, -148, -11, 45],
  ],
  [
    [-55, -147, -146, -31, 55, 60],
    [-88, -45, -28, 46, -26, -144],
    [-12, -107, -34, 150, 249, 66],
    [11, -15, -34, 27, -78, -50],
  ],
  [
    [56, 67, 108, 4, 2, -48],
    [58, 67, 89, 32, 32, -8],
    [-42, -31, -103, -30, -23, -8],
    [6, 4, -26, -10, 26, 12],
  ],
];
const h = [
  [
    [-6, -8, -5, 9],
    [-7, 9, -6, -8],
    [2, -7, 9, 8],
  ],
  [
    [7, 4, 4, -6],
    [9, 9, 4, -4],
    [-3, 7, -2, -3],
  ],
];

// Embed both index sets in the output strides. The first nonzero kernel
// term selects a triangular subsystem. After subtracting known terms, the
// next shifted pivot equation contains just one unknown. The reverse order
// uses the last nonzero term instead. Inputs are exact convolutions.
export const tensorDeconvolution = {
  pageid: 3849,
  revision: 416837,
  name: 'deconv',
  realLists: [0, 1],
  inputs: [
    [g.flat(2), f.flat(2), [4, 4, 6], [3, 2, 3]],
    [g.flat(2), h.flat(2), [4, 4, 6], [2, 3, 4]],
    [
      [0, 1.25, -0.5, 0, -0.625, 0.25],
      [0, 0.5, 0, -0.25],
      [1, 2, 3],
      [1, 2, 2],
    ],
  ],
  expected: [rows(h.flat()), rows(f.flat()), rows([[2.5, -1]])],
  javascript: `${display.javascript}

function deconv(product, filter, full, shape) {
  const rank = shape.length;
  let total = 1;
  for (let d=0; d<rank; d++) {
    total *= full[d] - shape[d] + 1;
  }
  const shifts = new Array(filter.length).fill(0);
  const bases = new Array(total).fill(0);
  let stride = 1;
  let block = 1;
  let step = 1;
  let axis = rank;
  while (axis > 0) {
    axis--;
    const size = full[axis]-shape[axis]+1;
    for (let j=0; j<filter.length; j++) {
      const col = Math.trunc(j/block) % shape[axis];
      shifts[j] += col*stride;
    }
    for (let i=0; i<total; i++) {
      const digit = Math.trunc(i/step) % size;
      bases[i] += digit*stride;
    }
    block *= shape[axis];
    stride *= full[axis];
    step *= size;
  }
  let pivot = 0;
  while (pivot < filter.length && filter[pivot] === 0.0) {
    pivot++;
  }
  if (pivot === filter.length) return "singular";
  const remain = new Array(product.length).fill(0.0);
  for (let k=0; k<product.length; k++) {
    remain[k] = product[k];
  }
  const answer = new Array(total).fill(0.0);
  for (let row=0; row<total; row++) {
    const start = bases[row];
    const value = remain[start+shifts[pivot]]/filter[pivot];
    answer[row] = value;
    for (let t=pivot; t<filter.length; t++) {
      remain[start+shifts[t]] -= value*filter[t];
    }
  }
  return display(answer,full[rank-1]-shape[rank-1]+1);
}`,
  python: `${display.python}

def deconv(signal, kernel, padded, dims):
    last = len(kernel)-1
    while last >= 0 and kernel[last] == 0.0:
        last -= 1
    if last < 0:
        return "singular"
    count = 1
    width = 1
    for d in range(len(dims)):
        width = padded[d]-dims[d]+1
        count *= width
    offsets = [0]*len(kernel)
    positions = [0]*count
    divisor = len(kernel)
    group = count
    for axis in range(len(dims)):
        span = padded[axis]-dims[axis]+1
        divisor = divisor // dims[axis]
        group = group // span
        for j in range(len(kernel)):
            coord = (j // divisor) % dims[axis]
            offsets[j] = offsets[j]*padded[axis]+coord
        for i in range(count):
            digit = (i // group) % span
            positions[i] = positions[i]*padded[axis]+digit
    rest = [0.0]*len(signal)
    for k in range(len(signal)):
        rest[k] = signal[k]
    result = [0.0]*count
    end = count
    while end > 0:
        end -= 1
        origin = positions[end]
        factor = rest[origin+offsets[last]]/kernel[last]
        result[end] = factor
        for t in range(last+1):
            rest[origin+offsets[t]] -= kernel[t]*factor
    return display(result,width)`,
  go: `${display.go}

func deconv(prod []float64, coeff []float64, extent []int, sizes []int) string {
    pivot := 0
    for pivot < len(coeff) && coeff[pivot] == 0.0 {
        pivot++
    }
    if pivot == len(coeff) {
        return "singular"
    }
    rank := len(extent)
    length := 1
    widths := make([]int,rank)
    for dim := 0; dim < rank; dim++ {
        widths[dim] = extent[dim]-sizes[dim]+1
        length *= widths[dim]
    }
    shifts := make([]int,len(coeff))
    for k := 0; k < len(coeff); k++ {
        n := k
        scale := 1
        d := rank
        for d > 0 {
            d--
            shifts[k] += (n % sizes[d])*scale
            scale *= extent[d]
            n = n / sizes[d]
        }
    }
    pending := make([]float64,len(prod))
    for j := 0; j < len(prod); j++ {
        pending[j] = prod[j]
    }
    out := make([]float64,length)
    for i := 0; i < length; i++ {
        pos := 0
        block := length
        for axis := 0; axis < rank; axis++ {
            block = block / widths[axis]
            pos = pos*extent[axis]+(i/block)%widths[axis]
        }
        value := pending[pos+shifts[pivot]] / coeff[pivot]
        out[i] = value
        for t := pivot; t < len(coeff); t++ {
            pending[pos+shifts[t]] -= value*coeff[t]
        }
    }
    return display(out,widths[rank-1])
}`,
  rust: `${display.rust}

fn deconv(data: Vec<f64>, weights: Vec<f64>, bounds: Vec<i64>, shape: Vec<i64>) -> String {
    let order = shape.len() as i64;
    let size = weights.len() as i64;
    let mut count = 1;
    for dim in 0..order {
        count *= bounds[dim as usize]-shape[dim as usize]+1;
    }
    let mut indexes = vec![0; (size+count) as usize];
    for flat in 0..size+count {
        let mut index = flat;
        if flat >= size {
            index -= size;
        }
        let mut stride = 1;
        let mut axis = order;
        while axis > 0 {
            axis -= 1;
            let mut width = shape[axis as usize];
            if flat >= size {
                width = bounds[axis as usize]-width+1;
            }
            indexes[flat as usize] += (index % width)*stride;
            index = index / width;
            stride *= bounds[axis as usize];
        }
    }
    let mut pivot = size-1;
    while pivot >= 0 && weights[pivot as usize] == 0.0 {
        pivot -= 1;
    }
    if pivot < 0 {
        return String::from("singular");
    }
    let mut rest = vec![0.0; data.len()];
    for j in 0..data.len() {
        rest[j] = data[j];
    }
    let mut result = vec![0.0; count as usize];
    for r in 0..count {
        let row = count-1-r;
        let start = indexes[(size+row) as usize];
        let value = rest[(start+indexes[pivot as usize]) as usize]/weights[pivot as usize];
        result[row as usize] = value;
        for t in 0..pivot+1 {
            let at = start+indexes[t as usize];
            rest[at as usize] -= weights[t as usize]*value;
        }
    }
    let width = bounds[(order-1) as usize]-shape[(order-1) as usize]+1;
    return display(result,width);
}`,
};
