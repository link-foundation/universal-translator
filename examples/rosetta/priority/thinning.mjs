// Each phase sees a frozen raster. Only centers with all eight neighbours
// are eligible. The reference checks for a single circular run by matching
// one contiguous interval of black pixels in the doubled ring.
const rasters = [
  [
    '00000000000000000000000000000000',
    '01111111110000000111111110000000',
    '01110001111000001111001111000000',
    '01110000111000001110000111000000',
    '01110001111000001110000000000000',
    '01111111110000001110000000000000',
    '01110111100000001110000111000000',
    '01110011110011101111001111011100',
    '01110001111011100111111110011100',
    '00000000000000000000000000000000',
  ],
  ['1111', '1111', '1111'],
  ['1'],
  ['01010', '00100', '01010'],
  ['00000', '01110', '01110', '01110', '00000'],
  ['000000', '011110', '010010', '010010', '011110', '000000'],
];

function protectsAxis(ring, phase) {
  const [n, e, s, w] = [0, 2, 4, 6].map((i) => ring[i] === '1');
  return phase === 0 ? e && s && (n || w) : n && w && (s || e);
}

export function skeleton(rows) {
  let image = rows;
  let previous;
  do {
    previous = image.join('');
    for (const phase of [0, 1]) {
      image = image.map((line, y) =>
        line.replace(/1/gu, (pixel, x) => {
          if (!x || !y || x + 1 === line.length || y + 1 === image.length) {
            return pixel;
          }
          const top = image[y - 1];
          const bottom = image[y + 1];
          const ring =
            top[x] +
            top[x + 1] +
            line[x + 1] +
            bottom[x + 1] +
            bottom[x] +
            bottom[x - 1] +
            line[x - 1] +
            top[x - 1];
          const count = ring.replaceAll('0', '').length;
          if (
            count < 2 ||
            count > 6 ||
            !(ring + ring).includes('1'.repeat(count))
          ) {
            return pixel;
          }
          return protectsAxis(ring, phase) ? pixel : '0';
        })
      );
    }
  } while (previous !== image.join(''));
  return image.join('\n');
}

export const thinning = {
  pageid: 9753,
  revision: 418215,
  name: 'thin',
  inputs: rasters.map((rows) => [
    Array.from(rows.join(''), Number),
    rows[0].length,
  ]),
  expected: rasters.map(skeleton),
  javascript: `function thin(pixels, width) {
  const size = pixels.length;
  const mask = new Array(size).fill(0);
  const ring = new Array(8).fill(0);
  let deletions = 1;
  while (deletions > 0) {
    deletions = 0;
    for (let phase = 0; phase < 2; phase++) {
      for (let p = width + 1; p < size - width - 1; p++) {
        const col = p % width;
        if (pixels[p] === 1 && col > 0 && col + 1 < width) {
          ring[0] = pixels[p - width];
          ring[1] = pixels[p - width + 1];
          ring[2] = pixels[p + 1];
          ring[3] = pixels[p + width + 1];
          ring[4] = pixels[p + width];
          ring[5] = pixels[p + width - 1];
          ring[6] = pixels[p - 1];
          ring[7] = pixels[p - width - 1];
          let count = 0;
          let rises = 0;
          for (let i = 0; i < 8; i++) {
            count += ring[i];
            if (ring[i] < ring[(i + 1) % 8]) rises++;
          }
          const start = phase * 4;
          const a = ring[start] * ring[start + 2];
          const b = ring[(start + 4) % 8] * ring[(start + 6) % 8];
          if (count >= 2 && count <= 6 && rises === 1 && a * ring[(start + 4) % 8] === 0 && b * ring[start + 2] === 0) mask[p] = 1;
        }
      }
      for (let k = 0; k < size; k++) {
        if (mask[k] === 1) {
          pixels[k] = 0;
          deletions++;
          mask[k] = 0;
        }
      }
    }
  }
  let out = "";
  for (let j = 0; j < size; j++) {
    if (j > 0 && j % width === 0) out += "\\n";
    const bit = pixels[j];
    out = \`\${out}\${bit}\`;
  }
  return out;
}`,
  python: `def thin(bits, width):
    size = len(bits)
    height = size // width
    remove = [0] * size
    ring = [0] * 8
    deletions = 1
    while deletions > 0:
        deletions = 0
        for phase in range(2):
            used = 0
            for y in range(1, height - 1):
                for x in range(1, width - 1):
                    p = y * width + x
                    if bits[p] == 1:
                        ring[0] = bits[p - width]
                        ring[2] = bits[p + 1]
                        ring[4] = bits[p + width]
                        ring[6] = bits[p - 1]
                        ring[1] = bits[p - width + 1]
                        ring[3] = bits[p + width + 1]
                        ring[5] = bits[p + width - 1]
                        ring[7] = bits[p - width - 1]
                        prev = ring[7]
                        total = 0
                        starts = 0
                        for i in range(8):
                            total += ring[i]
                            if prev == 0 and ring[i] == 1:
                                starts += 1
                            prev = ring[i]
                        block = ring[2] * ring[4] * (ring[0] + ring[6])
                        if phase == 1:
                            block = ring[0] * ring[6] * (ring[2] + ring[4])
                        if starts == 1 and total >= 2 and total <= 6 and block == 0:
                            remove[used] = p
                            used += 1
            for k in range(used):
                bits[remove[k]] = 0
            deletions += used
    out = ""
    for j in range(size):
        if j > 0 and j % width == 0:
            out += "\\n"
        digit = bits[j]
        out = f"{out}{digit}"
    return out`,
  go: `func thin(image []int, stride int) string {
  size := len(image)
  marks := make([]int, size)
  row := []int{-1,-1,0,1,1,1,0,-1}
  col := []int{0,1,1,1,0,-1,-1,-1}
  pass := 0
  quiet := 0
  for quiet < 2 {
    quiet++
    for p := stride; p < size - stride; p++ {
      x := p % stride
      if x > 0 && x < stride - 1 && image[p] == 1 {
        prev := image[p - stride - 1]
        transitions := 0
        black := 0
        for i := 0; i < 8; i++ {
          bit := image[p + row[i] * stride + col[i]]
          black += bit
          if bit > prev { transitions++ }
          prev = bit
        }
        n := image[p - stride]
        e := image[p + 1]
        s := image[p + stride]
        w := image[p - 1]
        blocked := n * e * s + e * s * w
        if pass == 1 { blocked = n * e * w + n * s * w }
        if black > 1 && black < 7 && transitions == 1 && blocked == 0 {
          marks[p] = 1
          quiet = 0
        }
      }
    }
    for k := 0; k < size; k++ {
      image[k] -= marks[k]
      marks[k] = 0
    }
    pass = 1 - pass
  }
  result := ""
  for j := 0; j < size; j++ {
    if j > 0 && j % stride == 0 { result += "\\n" }
    digit := image[j]
    result = fmt.Sprintf("%v%v", result, digit)
  }
  return result
}`,
  rust: `fn thin(mut image: Vec<i64>, width: i64) -> String {
  let size = image.len() as i64;
  let dx = vec![0,1,1,1,0,-1,-1,-1];
  let dy = vec![-1,-1,0,1,1,1,0,-1];
  let mut pending = vec![0; size as usize];
  let mut changes = 1;
  while changes > 0 {
    changes = 0;
    for phase in 0..2 {
      let mut count = 0;
      for p in width..size - width {
        let x = p % width;
        if x != 0 && x != width - 1 && image[p as usize] == 1 {
          let mut last = image[(p - width - 1) as usize];
          let mut edges = 0;
          let mut black = 0;
          for i in 0..8 {
            let at = p + dx[i as usize] + dy[i as usize] * width;
            let bit = image[at as usize];
            if bit != last { edges += 1; }
            black += bit;
            last = bit;
          }
          let north = image[(p - width) as usize];
          let south = image[(p + width) as usize];
          let east = image[(p + 1) as usize];
          let west = image[(p - 1) as usize];
          let mut keep = east * south * (north + west);
          if phase == 1 { keep = north * west * (east + south); }
          if edges == 2 && black >= 2 && black <= 6 && keep == 0 {
            pending[count as usize] = p;
            count += 1;
          }
        }
      }
      for k in 0..count {
        let index = pending[k as usize];
        image[index as usize] = 0;
      }
      changes += count;
    }
  }
  let mut out = String::new();
  for j in 0..size {
    if j > 0 && j % width == 0 { out.push_str("\\n"); }
    let bit = image[j as usize];
    out = format!("{}{}",out,bit);
  }
  out
}`,
};
