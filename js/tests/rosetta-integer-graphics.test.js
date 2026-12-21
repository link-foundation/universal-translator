import { renderPlot } from '../../examples/rosetta/integer-search/plot-svg.mjs';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { expect, it } from 'test-anywhere';

function exampleRows(id) {
  return tasks.find(({ pageid }) => pageid === id).expected;
}

it('checks integer examples for complete SVG rendering', () => {
  for (const task of tasks.filter((entry) => entry.plot)) {
    const { expected, plot } = task;
    const stdout = renderPlot(task, expected.join('\n'));
    expect(stdout.includes('NaN')).toBe(false);
    if (checkMedia(task, stdout)) {
      continue;
    }
    if (plot.kind === 'drift') {
      expect(stdout.split('<path ').length - 1).toBe(16 * 4 * 48);
      expect(stdout.includes('<animate')).toBe(false);
      continue;
    }
    if (plot.kind === 'pentaflake') {
      for (let order = 1; order <= 5; order++) {
        const svg = renderPlot(task, expected.join('\n'), order);
        expect(svg.split('<use ').length - 1).toBe(5 * order + 1);
        expect(svg.includes(`id="level${order}"`)).toBe(true);
      }
      continue;
    }
    if (plot.kind === 'star') {
      expect(stdout.includes('fill-rule="nonzero"')).toBe(true);
      expect(expected.slice(-2)).toEqual(expected.slice(0, 2));
    }
    if (
      ['rectangles', 'pendulum', 'rod', 'bars', 'snail'].includes(plot.kind)
    ) {
      expect(stdout.includes('repeatCount="indefinite"')).toBe(true);
      continue;
    }
    if (plot.kind === 'mesh') {
      expect(stdout.includes('<path')).toBe(true);
      expect(stdout.includes('<animate')).toBe(Boolean(plot.spin));
      continue;
    }
    if (plot.kind === 'voxels') {
      expect(stdout.split('<use ').length - 1).toBe(expected.length / 3);
      continue;
    }
    if (plot.kind === 'wheel') {
      expect(stdout.split('<path ').length).toBe(expected.length);
      continue;
    }
    if (plot.kind === 'raster') {
      const fills = [...stdout.matchAll(/<rect [^>]+fill="([^"]+)"/gu)].map(
        (match) => match[1]
      );
      expect(fills).toEqual(expected.map((index) => plot.palette[index]));
    } else if (plot.kind === 'dots') {
      expect(stdout.match(/<circle /gu).length).toBe(expected.length / 2);
    } else {
      const trace = stdout.match(/id="trace" d="([^"]+)"/u)[1];
      const points = [...trace.matchAll(/[ML](-?\d+) (-?\d+)/gu)].flatMap(
        ([, x, y]) => [Number(x), -Number(y) || 0]
      );
      expect(points).toEqual(expected);
    }
  }
});

it('checks integer examples for space filling paths on complete grids', () => {
  for (const [id, size] of [
    [11935, 8],
    [12013, 27],
  ]) {
    const values = exampleRows(id);
    const seen = new Set();
    for (let i = 0; i < values.length; i += 2) {
      const x = values[i];
      const y = values[i + 1];
      expect(x >= 0 && x < size && y >= 0 && y < size).toBe(true);
      if (i > 0) {
        expect(Math.abs(x - values[i - 2]) + Math.abs(y - values[i - 1])).toBe(
          1
        );
      }
      seen.add(x * size + y);
    }
    expect(seen.size).toBe(size * size);
  }
});

it('checks integer examples for the pendulum period and fading rectangles', () => {
  const samples = exampleRows(2491);
  expect(Math.min(...samples) < -19800).toBe(true);
  expect(samples.at(-1) > 19800).toBe(true);
  const rings = exampleRows(12012);
  for (let i = 3; i < rings.length; i += 3) {
    expect(
      rings[i] < rings[i - 3] &&
        rings[i + 1] < rings[i - 2] &&
        rings[i + 2] > rings[i - 1]
    ).toBe(true);
  }
});

it('clears each rod glyph at the quarter-second frame boundary', () => {
  const rod = tasks.find(({ pageid }) => pageid === 11987);
  const svg = renderPlot(rod, rod.expected.join('\n'));
  const glyphs = [
    ...svg.matchAll(
      /<text [^>]+>(.)<animate [^>]*calcMode="discrete" dur="1000ms" values="([^"]+)"/gu
    ),
  ];
  expect(glyphs.map(([, glyph]) => glyph).join('')).toBe('|/-\\');
  expect(glyphs.map(([, , mask]) => mask)).toEqual([
    '1;0;0;0',
    '0;1;0;0',
    '0;0;1;0',
    '0;0;0;1',
  ]);
  const invalid = [...rod.expected];
  invalid[1] = 60;
  expect(() => renderPlot(rod, invalid.join('\n'))).toThrow();
});

it('closes the six raster cycles and keeps each bar on screen', () => {
  const bars = tasks.find(({ pageid }) => pageid === 12391);
  const svg = renderPlot(bars, bars.expected.join('\n'));
  const paths = [
    ...svg.matchAll(/attributeName="y" values="([^"]+)" dur="4s"/gu),
  ];
  expect(paths.length).toBe(6);
  for (const [, path] of paths) {
    const y = path.split(';').map(Number);
    expect(y.length).toBe(41);
    expect(y[40]).toBe(y[0]);
    expect([Math.min(...y), Math.max(...y)]).toEqual([20, 420]);
  }
});

it('moves the snail across the stage with ten complete strides', () => {
  const rows = exampleRows(22178);
  expect(rows.slice(0, 3)).toEqual([-250, 0, 0]);
  expect(rows.slice(-3)).toEqual([550, 0, 0]);
  for (let stride = 0; stride < 10; stride++) {
    const peak = 24 * stride + 12;
    expect(rows.slice(peak, peak + 3)).toEqual([-210 + 80 * stride, 24, 16]);
    expect(rows.slice(peak + 13, peak + 15)).toEqual([0, 0]);
  }
});

it('checks integer examples for surface equations and track tangents', () => {
  const globe = exampleRows(22230);
  for (let i = 0; i < globe.length; i += 3) {
    expect(Math.abs(Math.hypot(...globe.slice(i, i + 3)) - 1000000) < 50).toBe(
      true
    );
  }
  const catenary = exampleRows(22136);
  for (let i = 0; i < catenary.length; i += 3) {
    const [x, y, z] = catenary.slice(i, i + 3);
    expect(Math.abs(Math.hypot(x, y) - 32000 * Math.cosh(z / 32000)) < 10).toBe(
      true
    );
  }
  const track = exampleRows(22266);
  for (let i = 0; i < track.length; i += 42) {
    expect(track[i + 18] - track[i + 21]).toBe(100000);
    expect(track[i + 19]).toBe(track[i + 22]);
  }
  const surface = exampleRows(22126);
  for (let i = 0; i < surface.length; i += 3) {
    const [x, y, z] = surface.slice(i, i + 3);
    expect(Math.hypot(x, y) + x).toBe(2 * (z / 10) ** 2);
  }
});

it('checks integer examples for the vertical cube, square roof and wing symmetry', () => {
  const cube = exampleRows(10610);
  expect(cube.slice(0, 3)).toEqual([0, 0, -1731]);
  expect(cube.slice(-3)).toEqual([0, 0, 1731]);
  for (let i = 0; i < 8; i++) {
    for (const bit of [1, 2, 4]) {
      const delta = [0, 1, 2].map(
        (j) => cube[3 * i + j] - cube[3 * (i ^ bit) + j]
      );
      expect(Math.abs(Math.hypot(...delta) - 2000) < 2).toBe(true);
    }
  }
  const house = exampleRows(14188);
  for (let i = 4; i < 8; i++) {
    const delta = house.slice(-3).map((value, j) => value - house[i * 3 + j]);
    expect(Math.abs(Math.hypot(...delta) - 140) < 0.01).toBe(true);
  }
  const wings = exampleRows(22224);
  const half = wings.length / 2;
  expect(wings.slice(half)).toEqual(
    wings
      .slice(0, half)
      .map((value, i) => (i % 3 === 1 && value !== 0 ? -value : value))
  );
});

it('checks integer examples for both sponge orders and their cavities', () => {
  for (const [id, side, count] of [
    [22233, 3, 20],
    [22237, 9, 400],
  ]) {
    const values = exampleRows(id);
    const cells = new Set();
    for (let i = 0; i < values.length; i += 3) {
      const xyz = values.slice(i, i + 3);
      cells.add(xyz.join(','));
      for (let scale = 1; scale < side; scale *= 3) {
        expect(
          xyz.filter((v) => Math.floor(v / scale) % 3 === 1).length < 2
        ).toBe(true);
      }
    }
    expect(cells.size).toBe(count);
  }
});

it('checks integer examples for neutral center and full saturation HSV primaries', () => {
  const colors = exampleRows(11385);
  expect(colors[0]).toBe(0xf0f0f0);
  expect(colors.slice(-36).filter((_, h) => h % 6 === 0)).toEqual([
    0xf00000, 0xf0f000, 0x00f000, 0x00f0f0, 0x0000f0, 0xf000f0,
  ]);
});

function checkMedia(task, stdout) {
  const { plot, expected } = task;
  if (plot.kind === 'gaussian') {
    checkGaussian(task, stdout);
    return true;
  }
  if (plot.kind === 'spirals') {
    // 1 at the centre, then 2 to its right, 3 above 2, and 5 above 6.
    const dots = [
      ...stdout.matchAll(/<circle cx="([^"]+)" cy="([^"]+)"/gu),
    ].map(([, x, y]) => [Number(x), Number(y)]);
    expect(dots.length).toBe(expected.filter(Boolean).length);
    const has = (x, y) => dots.some(([col, row]) => col === x && row === y);
    expect(has(11.5, 11.5)).toBe(false);
    expect(has(12.5, 11.5)).toBe(true);
    expect(has(12.5, 10.5)).toBe(true);
    expect(has(10.5, 10.5)).toBe(true);
    // The even grid starts at 41 in the lower left of the central four.
    expect(has(27.5, 12)).toBe(true);
    expect(has(28.5, 12)).toBe(false);
    expect(() =>
      renderPlot(task, [2, ...expected.slice(1)].join('\n'))
    ).toThrow();
    return true;
  }
  if (plot.kind === 'penrose') {
    expect(stdout.split('<use ').length - 1).toBe(10);
    let area = 0;
    for (let i = 0; i < task.expected.length; i += 7) {
      const [x, y, z, u, v, w] = task.expected.slice(i);
      area += Math.abs((y - x) * (w - u) - (z - x) * (v - u));
    }
    expect(task.expected.length).toBe(34 * 7);
    expect(Math.abs(area / (951 * 618) - 1) < 0.001).toBe(true);
    return true;
  }
  if (plot.kind === 'ticker') {
    expect(stdout.includes('Hello World! </text>')).toBe(true);
    expect(stdout.includes("addEventListener('click'")).toBe(true);
    const frames = JSON.parse(stdout.split('const frames = ')[1].split(';')[0]);
    for (const [text, next, previous] of frames) {
      expect(frames[next][0]).toBe(text.slice(-1) + text.slice(0, -1));
      expect(frames[previous][0]).toBe(text.slice(1) + text[0]);
    }
    return true;
  }
  if (plot.kind === 'mayan') {
    expect(task.expected.slice(0, 4)).toEqual([4005, 10, 0, 5]);
    expect(task.expected.slice(-5)).toEqual([19, 19, 19, 19, 19]);
    expect(stdout.includes('a18 12')).toBe(true);
    return true;
  }
  if (plot.kind === 'cistercian') {
    expect(task.expected.slice(-10)).toEqual([
      6789, 19, 18, 17, 16, 9876, 16, 17, 18, 19,
    ]);
    expect(stdout.split('M0 -48 V48').length - 1).toBe(8);
    return true;
  }
  return checkMotion(task, stdout);
}
function checkMotion(task, stdout) {
  const { plot } = task;
  if (plot.kind === 'fountain') {
    expect(stdout.split('<animateMotion ').length - 1).toBe(320);
    expect(new Set(task.expected).size).toBe(320);
    return true;
  }
  if (plot.kind === 'galton') {
    expect(stdout.split('<animateMotion ').length - 1).toBe(12);
    expect(stdout.split('<circle r="4"').length - 1).toBe(15);
    expect(stdout.includes('begin="11s"')).toBe(true);
    const invalid = task.expected.slice();
    invalid[0] += 100;
    expect(() => renderPlot(task, invalid.join('\n'))).toThrow();
    return true;
  }
  if (plot.kind === 'spinners') {
    expect(stdout.split('<animateTransform ').length - 1).toBe(5);
    expect(task.expected.filter((_, i) => i % 60 === 0)).toEqual([
      0, 72, 144, 216, 288,
    ]);
    return true;
  }
  if (plot.kind === 'seconds') {
    expect(task.expected[59]).toBe(354);
    expect(stdout.includes('setTimeout(update, 1000 - now % 1000)')).toBe(true);
    return true;
  }
  if (plot.kind === 'pixel') {
    const yellow = task.pageid === 11947;
    expect(
      stdout.includes(
        yellow ? 'width="640" height="480"' : 'width="320" height="240"'
      )
    ).toBe(true);
    expect(
      stdout.includes(
        yellow
          ? 'fill="#ffff00"'
          : 'x="100" y="100" width="1" height="1" fill="#ff0000"'
      )
    ).toBe(true);
    return true;
  }
  if (plot.kind === 'sheet') {
    expect(stdout.includes('width="612pt" height="792pt"')).toBe(true);
    const rows = stdout.split('\n').filter((line) => line.startsWith('<rect'));
    for (let i = 1; i <= 11; i++) {
      const band = rows.filter((line) => line.includes(`y="${(i - 1) * 72}"`));
      expect(band.length).toBe(Math.ceil(612 / i));
      expect(band.at(-1).includes(`width="${612 % i || i}"`)).toBe(true);
      expect(band.slice(0, 8).map((line) => line.split('"').at(-2))).toEqual(
        task.pageid === 7129
          ? [
              'white',
              'black',
              'white',
              'black',
              'white',
              'black',
              'white',
              'black',
            ]
          : [
              'black',
              'red',
              'lime',
              'blue',
              'magenta',
              'cyan',
              'yellow',
              'white',
            ]
      );
    }
    return true;
  }
  return false;
}

it('matches Hough diagonal peaks and a closed subdivided cube', () => {
  expect(exampleRows(3125).slice(12, 16)).toEqual([51, 255, 51, 255]);
  const rows = exampleRows(3058);
  const vertices = new Set();
  const edges = new Map();
  for (let i = 0; i < rows.length; i += 12) {
    const quad = Array.from({ length: 4 }, (_, j) =>
      rows.slice(i + j * 3, i + j * 3 + 3).join(',')
    );
    for (let j = 0; j < 4; j++) {
      vertices.add(quad[j]);
      const edge = [quad[j], quad[(j + 1) % 4]].sort().join('/');
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  expect(vertices.size).toBe(26);
  expect(edges.size).toBe(48);
  expect([...edges.values()].every((count) => count === 2)).toBe(true);
});

it('keeps weak pixels connected to the strong edge and removes the isolated step', () => {
  const pixels = exampleRows(8539);
  for (let i = 0; i < 7; i++) {
    expect(pixels.slice(i * 12, i * 12 + 12)).toEqual([
      0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
  }
});

// Generate every composite point in the disk as a product of two
// nonunits. The smaller factor has norm at most 50, so it suffices to
// search its two coordinates from -7 to 7.
function gaussianComposites() {
  const composites = new Set();
  for (let x = -7; x <= 7; x++) {
    for (let y = -7; y <= 7; y++) {
      const norm = x * x + y * y;
      if (norm < 2 || norm > 50) {
        continue;
      }
      const limit = Math.floor(50 / Math.sqrt(norm));
      for (let a = -limit; a <= limit; a++) {
        for (let b = -limit; b <= limit; b++) {
          if (a * a + b * b > 1) {
            composites.add(`${x * a - y * b},${x * b + y * a}`);
          }
        }
      }
    }
  }
  return composites;
}

function checkGaussian(task, svg) {
  const dots = [...svg.matchAll(/<circle cx="(-?\d+)" cy="(-?\d+)"/gu)].map(
    ([, a, b]) => `${a},${-Number(b)}`
  );
  const composites = gaussianComposites();
  const expected = [];
  for (let x = -50; x <= 50; x++) {
    for (let y = -50; y <= 50; y++) {
      const norm = x * x + y * y;
      if (norm > 1 && norm <= 2500 && !composites.has(`${x},${y}`)) {
        expected.push(`${x},${y}`);
        if (norm < 100) {
          expect(svg).toContain(`(${x}, ${y})`);
        }
      }
    }
  }
  expect(dots.sort()).toEqual(expected.sort());
  expect(() =>
    renderPlot(task, [51, ...task.expected.slice(1)].join('\n'))
  ).toThrow();
}
