// Render only reviewed inputs. All output pixels and dots come from the
// programs and must match the independent references before display.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { renderPlot } from '../../examples/rosetta/integer-search/plot-svg.mjs';
import { primeSpiral } from '../../examples/rosetta/integer-search/prime-spiral.mjs';
import { dithering } from '../../examples/rosetta/integer-search/dithering.mjs';

function plot(task) {
  const values = execFileSync(process.execPath, ['-'], {
    input: task.js,
    encoding: 'utf8',
  });
  assert.equal(values, `${task.expected.join('\n')}\n`);
  return renderPlot(task, values);
}

const shades = Array.from({ length: 12 }, (_, index) => {
  const shade = Math.round((index * 255) / 11);
  return `<rect x="${index}" width="1" height="12" fill="rgb(${shade},${shade},${shade})"/>`;
});
console.log(`<!doctype html><meta charset="utf-8"><title>Prime spirals and dithering</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px;display:grid;grid-template-columns:372px 276px 276px;gap:24px;background:#f3f6fa;color:#142738;font:15px sans-serif}
span{color:#42547d;letter-spacing:1px;font:bold 13px monospace}
h2{font-size:20px;margin:6px 0 16px}
svg{display:block;width:100%;height:276px;background:white}
</style>
<section><span>PAGE 10494 · 23 × 23 AND 6 × 6</span><h2>Prime spirals from 1 and 41</h2>${plot(primeSpiral)}</section>
<section><span>INPUT · 12 × 12</span><h2>Grayscale ramp</h2><svg viewBox="0 0 12 12" shape-rendering="crispEdges">${shades.join('')}</svg></section>
<section><span>PAGE 21717 · 12 × 12</span><h2>Floyd–Steinberg dithering</h2>${plot(dithering)}</section>`);
