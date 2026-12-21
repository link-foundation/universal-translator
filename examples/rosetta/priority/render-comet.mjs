// Pipe any of the four programs' stdout here. All values come from stdin.
import { readFileSync } from 'node:fs';

const cells = readFileSync(0, 'utf8').trim().split(/\s+/u);
if (cells.length !== 1000 || cells.some((cell) => !/^\d{1,6}$/u.test(cell))) {
  throw new Error('Expected 999 counts through 2,000 and one at 1,000,000');
}
const million = cells.pop();
const counts = cells.map(Number);
const top = Math.ceil(Math.max(1, ...counts) / 20) * 20;

const grid = [];
for (let i = 0; i <= 5; i++) {
  const y = 476 - 72 * i;
  const x = 76 + 112 * i;
  grid.push(`<path stroke="#d7dfdc" d="M76 ${y}H636 M${x} 116V476"/>
<text text-anchor="end" x="62" y="${y + 5}">${(i * top) / 5}</text>
<text text-anchor="middle" x="${x}" y="502">${400 * i}</text>`);
}
const dots = counts.map((count, i) => {
  const n = 2 * i + 4;
  const x = (76 + (560 * n) / 2000).toFixed(2);
  const y = (476 - (360 * count) / top).toFixed(2);
  return `<circle cx="${x}" cy="${y}" r="2.2"><title>G(${n}) = ${count}</title></circle>`;
});
const rows = [];
for (let i = 0; i < 10; i++) {
  const y = 136 + 34 * i;
  const values = counts.slice(10 * i, 10 * i + 10);
  const cellsInRow = values.map(
    (n, j) => `<text x="${712 + j * 34}" y="${y}">${n}</text>`
  );
  rows.push(
    `<g>${i % 2 === 0 ? `<rect x="695" y="${y - 22}" width="340" height="34" fill="#e1ece9"/>` : ''}${cellsInRow.join('')}</g>`
  );
}
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="572" viewBox="0 0 1080 572" font-family="sans-serif" fill="#153444">
<title>Goldbach's comet</title>
<rect width="1080" height="572" fill="#f8faf7"/>
<text x="44" y="50" font-size="30" font-weight="bold">Goldbach’s comet</text>
<text x="76" y="94">G(E) · unordered pairs of primes</text>
<g font-size="14">${grid.join('\n')}</g>
<g fill="#006962" opacity="0.88">${dots.join('\n')}</g>
<text text-anchor="middle" x="356" y="538">Even integer E</text>
<text x="695" y="94">First 100 counts · E from 4 to 202</text>
<g text-anchor="middle" font-family="monospace" font-size="16">${rows.join('\n')}</g>
<text x="695" y="514" font-size="23" font-weight="bold" fill="#a9471e">G(1,000,000) = ${million}</text>
</svg>`);
