// Four (x,y) pairs stored as decimal digits, first pair at the right.
// Multiples of 12 represent all possible centroid coordinates exactly.
export const classifySource = `function classify(k, data) {
  let seed = 18;
  seed = (seed * 25173 + 13849) % 65536;
  let skip = Math.trunc((seed * 4) / 65536);
  let sample = data;
  while (skip > 0) {
    sample = Math.trunc(sample / 100);
    skip--;
  }
  let x = Math.trunc(sample / 10) % 10;
  let y = sample % 10;
  let u = x;
  let v = y;
  let total = 0;
  let pick = 0;
  seed = (seed * 25173 + 13849) % 65536;
  for (let pass = 0; pass < k; pass++) {
    sample = data;
    pick = Math.trunc((seed * total) / 65536);
    while (sample > 0) {
      let a = Math.trunc(sample / 10) % 10;
      let b = sample % 10;
      let weight = (a - x) * (a - x) + (b - y) * (b - y);
      if (pass === 0) {
        total += weight;
      }
      if (pass === 1) {
        if (pick < weight) {
          u = a;
          v = b;
          sample = 0;
        }
        pick -= weight;
      }
      sample = Math.trunc(sample / 100);
    }
  }
  x *= 12;
  y *= 12;
  u *= 12;
  v *= 12;
  let labels = 0;
  let previous = 1;
  while (labels !== previous) {
    previous = labels;
    labels = 0;
    sample = data;
    let sx = 0;
    let sy = 0;
    let tx = 0;
    let ty = 0;
    let size = 0;
    while (sample > 0) {
      let px = (Math.trunc(sample / 10) % 10) * 12;
      let py = (sample % 10) * 12;
      let near = (x - px) * (x - px) + (y - py) * (y - py);
      let far = (u - px) * (u - px) + (v - py) * (v - py);
      let group = 1;
      if (k === 2) {
        if (far < near) {
          group = 2;
        }
      }
      labels = labels * 10 + group;
      if (group === 1) {
        sx += px;
        sy += py;
        size++;
      }
      if (group === 2) {
        tx += px;
        ty += py;
      }
      sample = Math.trunc(sample / 100);
    }
    if (size > 0) {
      x = Math.trunc(sx / size);
      y = Math.trunc(sy / size);
    }
    if (size < 4) {
      u = Math.trunc(tx / (4 - size));
      v = Math.trunc(ty / (4 - size));
    }
  }
  return labels;
}`;

// Emit the full body with its two arguments bound at the call site.
// This exceeds the SQLite planner's limit on inlined helper size.
function program(k, data) {
  const source = classifySource;
  const body = source
    .slice(source.indexOf('{') + 1, source.lastIndexOf('}'))
    .replace(/^ {2}/gmu, '')
    .trim()
    .replace('return labels;', 'console.log(labels);');
  return `let k = ${k};
let data = ${data};
${body}`;
}

export const seededClusters = {
  pageid: 7179,
  revision: 414960,
  expected: [1112],
  js: program(2, 99351311),
  python: `data = 99351311
first = 8211
second = 8808
index = first // 16384
items = data
while index > 0:
    items = items // 100
    index = index - 1
tail = items // 10
x = tail % 10
y = items % 10
total = 0
passnum = 0
u = x
v = y
while passnum < 2:
    items = data
    threshold = total * second
    while items > 0:
        tail = items // 10
        a = tail % 10
        b = items % 10
        dx = a - x
        dy = b - y
        dx = dx * dx
        dy = dy * dy
        weight = dx + dy
        if passnum == 0:
            total = total + weight
        if passnum == 1:
            cut = weight * 65536
            threshold = threshold - cut
            if threshold < 0:
                u = a
                v = b
                items = 0
        items = items // 100
    passnum = passnum + 1
x = x * 12
y = y * 12
u = u * 12
v = v * 12
labels = 0
last = 1
while labels != last:
    last = labels
    labels = 0
    items = data
    sx = 0
    sy = 0
    tx = 0
    ty = 0
    count = 0
    while items > 0:
        tail = items // 10
        a = tail % 10
        b = items % 10
        a = a * 12
        b = b * 12
        dx = x - a
        dy = y - b
        dx = dx * dx
        dy = dy * dy
        near = dx + dy
        dx = u - a
        dy = v - b
        dx = dx * dx
        dy = dy * dy
        far = dx + dy
        labels = labels * 10
        if near <= far:
            labels = labels + 1
            count = count + 1
            sx = sx + a
            sy = sy + b
        if far < near:
            labels = labels + 2
            tx = tx + a
            ty = ty + b
        items = items // 100
    x = sx // count
    y = sy // count
    other = 4 - count
    u = tx // other
    v = ty // other
print(labels)`,
};
