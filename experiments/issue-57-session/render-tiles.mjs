// Render the checked programs' actual P3 output as a static review sheet.
// Run with node experiments/issue-57-session/render-tiles.mjs > tiles.html
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const tasks = new URL('../../examples/rosetta/', import.meta.url);
const file = (name) => readFileSync(new URL(name, tasks), 'utf8');
const program = fileURLToPath(
  new URL('integer-search/display-tiles.mjs', tasks)
);

function pixmap(page) {
  if (!page) {
    return file('integer-search/tiles.ppm');
  }
  const { source, runs } = JSON.parse(file(`${page}.json`));
  const stdout = execFileSync(process.execPath, ['-'], {
    input: source,
    encoding: 'utf8',
  });
  assert.equal(stdout, runs[0].stdout);
  return execFileSync(process.execPath, [program, String(page)], {
    input: stdout,
    encoding: 'utf8',
  });
}

function panel(page, title) {
  const [encoding, w, h, maximum, ...channels] = pixmap(page)
    .trim()
    .split(/\s+/u);
  assert.equal(encoding, 'P3');
  assert.equal(channels.length, w * h * 3);
  const pixels = Array.from({ length: w * h }, (_, i) => {
    const rgb = channels
      .slice(3 * i, 3 * i + 3)
      .map((value) => Math.round((255 * value) / maximum));
    return `<rect x="${i % w}" y="${Math.floor(i / w)}" width="1" height="1" fill="rgb(${rgb})"/>`;
  });
  return `<section><span>${page ? `PAGE ${page}` : 'INPUT'} · ${w} × ${h}</span><h2>${title}</h2><svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${pixels.join('')}</svg></section>`;
}

console.log(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Rosetta Code pixel checks</title>
<style>
body{margin:0;padding:24px;display:grid;grid-template-columns:repeat(4,240px);gap:24px;background:#f4f6fb;color:#142738;font:15px sans-serif}
span{color:#42547d;letter-spacing:1px;font:bold 13px monospace}
h2{font-size:19px;margin:6px 0 16px}
svg{display:block;width:240px;height:240px}
</style>
${panel(0, 'Source pixels')}${panel(1558, 'Median threshold')}${panel(9614, 'Bilinear interpolation')}${panel(1924, 'Wu’s line')}
`);
