// Run the reviewed JS solution on a finer grid than the task's integer table.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { chiSquared } from '../../examples/rosetta/priority/chi-squared.mjs';

const grid = Array.from({ length: 401 }, (_, i) => i / 40);
const curves = JSON.parse(
  execFileSync(process.execPath, ['-'], {
    input: `${chiSquared.javascript}
const grid = ${JSON.stringify(grid)};
console.log(JSON.stringify([1, 2, 3].map(k =>
    grid.map(x => evaluate(k, [x]).split(" ")[1]))));`,
    encoding: 'utf8',
  })
);
const colors = ['#6346a4', '#b14819', '#1165a5', '#007660'];
const curvesSvg = curves.map((series, i) => {
  for (let x = 0; x <= 10; x++) {
    assert.equal(series[x * 40], chiSquared.expected[i * 11 + x].split(' ')[1]);
  }
  const points = series.map((y, j) => {
    // The density at zero is infinite for k=1. The clip path hides the
    // overshoot, and the annotation explains where the curve continues.
    assert.ok(Number.isFinite(+y) || (i === 0 && !j && y === 'Infinity'));
    return `${80 + grid[j] * 72},${(440 - Math.min(1, y) * 500).toFixed(3)}`;
  });
  return `<polyline stroke="${colors[i + 1]}" points="${points.join(' ')}"/>`;
});
const rows = Array.from({ length: 7 }, (_, j) => {
  const y = 440 - 50 * j;
  return `<path d="M80 ${y}H800" stroke="#d7dee6"/>
    <text x="66" y="${y + 5}" text-anchor="end">${(j / 10).toFixed(1)}</text>`;
});
const cols = Array.from(
  { length: 11 },
  (_, j) => `<text x="${80 + 72 * j}" y="465" text-anchor="middle">${j}</text>`
);
const legend = colors.map(
  (color, k) =>
    `<g transform="translate(${k ? 290 + k * 130 : 43},83)" fill="${color}">
    <path d="M0 -5h28" stroke="${color}" stroke-width="4"/>
    <text x="38" font-weight="600">k = ${k}${k ? '' : '   ·   point mass at zero'}</text>
  </g>`
);
console.log(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Chi-squared distributions</title>
<style>body{margin:0}svg{display:block;font:16px sans-serif}</style>
<svg id="chart" role="img" aria-labelledby="title detail" width="860" height="552" viewBox="0 0 860 552" fill="#243d50">
<rect width="860" height="552" fill="#f7fafc"/>
<text id="title" x="42" y="45" font-size="26" font-weight="700">Chi-squared density by degrees of freedom</text>
${legend.join('')}
<rect x="80" y="140" width="720" height="300" fill="white"/>
${rows.join('')}${cols.join('')}
<text x="80" y="124">Density</text>
<text x="440" y="492" text-anchor="middle">Statistic x</text>
<clipPath id="window"><rect x="80" y="140" width="720" height="300"/></clipPath>
<g stroke-width="3.5" fill="none" clip-path="url(#window)">${curvesSvg.join('')}</g>
<path d="M80 440V147" stroke="${colors[0]}" stroke-dasharray="6 5" stroke-width="3"/>
<path d="M72 156L80 139L88 156Z" fill="${colors[0]}"/>
<text x="777" y="176" text-anchor="end" fill="${colors[1]}">For k = 1, the density tends to ∞ as x approaches 0.</text>
<text id="detail" x="42" y="530" font-size="15">For k = 0, all probability is at x = 0. The dashed arrow marks that discrete mass of 1.</text>
</svg>`);
