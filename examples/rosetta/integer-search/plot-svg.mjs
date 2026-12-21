import { gaussianSvg } from './gaussian-primes.mjs';
import { penroseSvg } from './penrose.mjs';
import { tickerSvg, mayanSvg, cistercianSvg } from './lettering.mjs';
import { fountainSvg, galtonSvg, radialSvg } from './dynamics.mjs';
import { windowSvg, sheetSvg } from './printMedia.mjs';
import { wheelSvg } from './colour-wheel.mjs';
import { voxelSvg } from './voxel-svg.mjs';
import { meshSvg } from './mesh-svg.mjs';
import { barsSvg, rodSvg, snailSvg } from './frame-svg.mjs';
import { motionSvg } from './motion-svg.mjs';
function spirals({ sizes }, values) {
  let index = 0;
  let left = 0;
  const height = Math.max(...sizes);
  const dots = [];
  for (const size of sizes) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const bit = values[index++];
        if (bit === 1) {
          dots.push(
            `<circle cx="${left + x + 0.5}" cy="${(height - size) / 2 + y + 0.5}" r="0.35"/>`
          );
        } else if (bit !== 0) {
          throw new Error('Expected a binary prime mask');
        }
      }
    }
    left += size + 2;
  }
  return {
    box: `0 0 ${left - 2} ${height}`,
    body: `<g fill="#184d74">${dots.join('\n')}</g>`,
  };
}

function drift(values) {
  const colors = ['#050510', '#2441a5', '#fff', '#ffdb24'];
  const rings = [];
  for (let i = 0; i < values.length; i += 4) {
    const [x, y, level, cycle] = values.slice(i, i + 4);
    if (cycle !== 123 && cycle !== 321) {
      throw new Error('Invalid contrast cycle');
    }
    const order = String(cycle).padStart(4, '0');
    const r = level * 20;
    const wedges = Array.from({ length: 48 }, (_, index) => {
      const fill = colors[Number(order[index % 4])];
      return `<path transform="rotate(${index * 7.5})" d="M${r} 0 l${-0.009 * r} ${0.131 * r} L${(r - 20) * 0.991} ${(r - 20) * 0.131} L${r - 20} 0 Z" fill="${fill}" stroke="${fill}" stroke-width="0.35"/>`;
    });
    rings.push(
      `<g transform="translate(${x * 180 + 90} ${y * 180 + 90})">${wedges.join('\n')}</g>`
    );
  }
  return { box: '0 0 720 720', body: rings.join('\n') };
}

function card({ bands, repeat = 1, palette }, values) {
  const width = 768 / repeat;
  const height = 384 / bands.length;
  let cursor = 0;
  const bars = bands.flatMap((count, row) =>
    Array.from({ length: count }, (_, column) => {
      const fill = palette[values[cursor++]];
      if (!fill) {
        throw new Error('Invalid test card color');
      }
      const step = width / count;
      return `<rect x="${column * step}" y="${row * height}" width="${step}" height="${height}" fill="${fill}"/>`;
    })
  );
  const tiles = Array.from(
    { length: repeat },
    (_, i) => `<use href="#bars" x="${width * i}"/>`
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="384" viewBox="0 0 768 384" shape-rendering="crispEdges">
<defs><g id="bars">${bars.join('\n')}</g></defs>
${tiles.join('\n')}
</svg>\n`;
}

function pentagons(values, order) {
  if (!Number.isInteger(order) || order < 1 || order > 5) {
    throw new Error('Expected pentagon order 1 through 5');
  }
  const points = Array.from({ length: 5 }, (_, i) => {
    let x = 0;
    let y = 0;
    for (let j = order; j <= 5; j++) {
      x += values[j * 10 + 2 * i];
      y -= values[j * 10 + 2 * i + 1];
    }
    return `${x},${y}`;
  });
  const groups = [
    `<polygon id="level${order}" points="${points.join(' ')}" fill="#115972"/>`,
  ];
  for (let level = order - 1; level >= 0; level--) {
    const copies = Array.from({ length: 5 }, (_, i) => {
      const offset = 10 * level + 2 * i;
      return `<use href="#level${level + 1}" x="${values[offset]}" y="${-values[offset + 1]}"/>`;
    });
    groups.push(`<g id="level${level}">${copies.join('\n')}</g>`);
  }
  return {
    box: '-10000 -10500 20000 20000',
    body: `<defs>${groups.join('\n')}</defs><use href="#level0"/>`,
  };
}

export function renderPlot(task, input, order = 5) {
  const values = input.trim().split(/\s+/u).map(Number);
  if (
    values.length !== task.expected.length ||
    !values.every(Number.isSafeInteger)
  ) {
    throw new Error(`Expected ${task.expected.length} integer rows`);
  }
  const { kind, width, palette } = task.plot;
  if (kind === 'pixel') {
    return windowSvg(values);
  }
  if (kind === 'sheet') {
    return sheetSvg(values);
  }
  if (task.plot.bands) {
    return card(task.plot, values);
  }
  const ink = '#184d74';
  function raster() {
    function cell(value, i) {
      const fill = palette[value];
      if (!fill) {
        throw new Error('Invalid palette index');
      }
      return `<rect x="${i % width}" y="${Math.floor(i / width)}" width="1" height="1" fill="${fill}"/>`;
    }
    if (task.plot.layers) {
      let start = 0;
      const groups = task.plot.layers.flatMap((count, row) =>
        Array.from({ length: count }, (_, column) => {
          const label = ['RGB', 'CMY', 'CMYK'][row][column];
          const x = 1 + (4 - count) * 3 + column * 6;
          const y = 2 + row * 8;
          const pixels = values.slice(start, start + width * width).map(cell);
          start += width * width;
          return `<g transform="translate(${x} ${y})">
<text x="2.5" y="-0.5" text-anchor="middle" font-family="sans-serif" font-size="0.9" fill="#184d74">${label}</text>
<svg width="5" height="5" shape-rendering="crispEdges">${pixels.join('\n')}</svg>
<path d="M0 0 H5 V5 H0 Z" fill="none" stroke="#7e8d9c" stroke-width="0.03"/>
</g>`;
        })
      );
      return { box: '0 0 25 25', body: groups.join('\n') };
    }
    const cells = values.map(cell);
    return {
      box: `0 0 ${width} ${values.length / width}`,
      body: `<g shape-rendering="crispEdges">${cells.join('\n')}</g>`,
    };
  }
  function drawing() {
    const xs = values.filter((_, i) => i % 2 === 0);
    const ys = values.filter((_, i) => i % 2 === 1).map((y) => -y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const w = Math.max(...xs) - left;
    const h = Math.max(...ys) - top;
    const unit = Math.max(w, h) / 240;
    const box = [
      left - 5 * unit,
      top - 5 * unit,
      w + 10 * unit,
      h + 10 * unit,
    ].join(' ');
    const path = xs
      .map(
        (x, i) =>
          `${i === 0 || (kind === 'segments' && i % 2 === 0) || (kind === 'squares' && i % 5 === 0) ? 'M' : 'L'}${x} ${ys[i]}`
      )
      .join(' ');
    if (kind === 'star') {
      const backdrop = `<rect x="${left - 5 * unit}" y="${top - 5 * unit}" width="${w + 10 * unit}" height="${h + 10 * unit}" fill="#f3f5eb"/>`;
      return {
        box,
        body: `${
          backdrop
        }<path id="trace" d="${path}" fill="#eab641" fill-rule="nonzero" stroke="${ink}" stroke-width="${2 * unit}" stroke-linejoin="round"/>`,
      };
    }
    const axes =
      kind === 'chart'
        ? `<path d="M0 0 H${left + w} M0 0 V${top}" fill="none" stroke="#9caec0" stroke-width="4"/>`
        : '';
    const lines = `<path id="trace" d="${path}" stroke="${ink}" stroke-width="${unit}" fill="none" stroke-linejoin="round"/>`;
    const points = `<g fill="${ink}" transform="scale(${unit})">${xs.map((x, i) => `<circle cx="${x / unit}" cy="${ys[i] / unit}" r="${kind === 'chart' ? 2 : 1.2}"/>`).join('\n')}</g>`;
    return {
      box,
      body:
        axes +
        (kind === 'dots' ? '' : lines) +
        (kind === 'dots' || kind === 'chart' ? points : ''),
    };
  }
  const renderers = {
    penrose: () => penroseSvg(values),
    ticker: () => tickerSvg(values),
    mayan: () => mayanSvg(values),
    cistercian: () => cistercianSvg(values),
    fountain: () => fountainSvg(values),
    galton: () => galtonSvg(values),
    spinners: () => radialSvg(values),
    seconds: () => radialSvg(values),
    drift: () => drift(values),
    pentaflake: () => pentagons(values, order),
    voxels: () => voxelSvg(task.plot, values),
    mesh: () => meshSvg(task.plot, values),
    wheel: () => wheelSvg(values),
    rod: () => rodSvg(values),
    bars: () => barsSvg(values),
    snail: () => snailSvg(values),
    pendulum: () => motionSvg(kind, values),
    rectangles: () => motionSvg(kind, values),
    gaussian: () => gaussianSvg(values),
    spirals: () => spirals(task.plot, values),
    raster,
  };
  const { box, body } = (renderers[kind] ?? drawing)();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="${box}">\n${body}\n</svg>\n`;
}
