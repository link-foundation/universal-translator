import { readFileSync } from 'node:fs';
const page = process.argv[2];
const formats = { 1558: [5, 1], 9614: [8, 49], 1924: [8, 14] };
if (!Object.hasOwn(formats, page)) {
  throw new Error('Expected page number 1558, 9614 or 1924');
}
const [size, maximum] = formats[page];
const values = readFileSync(0, 'utf8').trim().split(/\s+/u);
const limit = page === '9614' ? 124999 : maximum;
if (
  values.length !== size * size ||
  values.some((v) => !/^\d+$/u.test(v) || Number(v) > limit)
) {
  throw new Error('Invalid pixel count or value');
}
const pixels = values
  .map(Number)
  .map((n) =>
    page === '9614'
      ? [Math.trunc(n / 2500), Math.trunc(n / 50) % 50, n % 50]
      : [n, n, n]
  );
process.stdout.write(
  `P3\n${size} ${size}\n${maximum}\n${pixels.map((p) => p.join(' ')).join('\n')}\n`
);
