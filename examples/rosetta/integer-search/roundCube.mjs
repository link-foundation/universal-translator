// A closed cube is regular. Each of its eight vertices touches three
// faces and the three incident edges are parallel to the coordinate axes.
function quads() {
  const rows = [];
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 8; i++) {
      const vertex = [1, 2, 4].map((bit) => (i & bit ? 36 : -36));
      const faces = [0, 1, 2].map((j) =>
        vertex.map((v, k) => (j === k ? v : 0))
      );
      const centers = faces.map((face) => vertex.map((x, j) => x - face[j]));
      const edge = (axis) =>
        centers[axis].map(
          (x, j) =>
            (x * 2 + faces[(axis + 1) % 3][j] + faces[(axis + 2) % 3][j]) / 4
        );
      const average = (list, k) => list.reduce((sum, p) => sum + p[k], 0) / 3;
      const corner = vertex.map(
        (_, j) => (average(faces, j) + 2 * average(centers, j)) / 3
      );
      rows.push(
        ...corner,
        ...edge((n + 1) % 3),
        ...faces[n],
        ...edge((n + 2) % 3)
      );
    }
  }
  return rows;
}
export const roundCube = {
  pageid: 3058,
  revision: 414106,
  plot: { kind: 'mesh', model: 'quads' },
  expected: quads(),
  js: `let radius = 36;
let face = Math.floor((radius + radius + radius + radius) / 4);
let average = Math.floor(face / 3);
let midpoint = Math.floor(2 * radius / 3);
let corner = Math.floor((average + midpoint * 2) / 3);
let edge = Math.floor((2 * radius + face) / 4);
for (let normal = 0; normal < 3; normal++) {
  for (let vertex = 0; vertex < 8; vertex++) {
    for (let point = 0; point < 4; point++) {
      let bits = vertex;
      for (let axis = 0; axis < 3; axis++) {
        let value = corner;
        if (point === 1) {
          value = edge;
          if (axis === (normal + 1) % 3) {
            value = 0;
          }
        }
        if (point === 2) {
          value = 0;
          if (axis === normal) {
            value = face;
          }
        }
        if (point === 3) {
          value = edge;
          if (axis === (normal + 2) % 3) {
            value = 0;
          }
        }
        if (bits % 2 === 0) {
          value = 0 - value;
        }
        bits = Math.floor(bits / 2);
        console.log(value);
      }
    }
  }
}`,
  python: `radius = 36
weighted = radius * 5
vertex = weighted // 9
weight = radius * 3
edge = weight // 4
index = 0
while index < 288:
    normal = index // 96
    code = index // 12
    position = index // 3
    kind = position % 4
    axis = index % 3
    offset = axis + 3
    delta = offset - normal
    local = delta % 3
    value = edge
    if kind == 0:
        value = vertex
    if kind == 2:
        value = 0
        if local == 0:
            value = radius
    if kind == 1:
        if local == 1:
            value = 0
    if kind == 3:
        if local == 2:
            value = 0
    while axis > 0:
        code = code // 2
        axis = axis - 1
    sign = code % 2
    if sign == 0:
        value = 0 - value
    print(value)
    index = index + 1`,
};
