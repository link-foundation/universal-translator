import { lookup, select } from './packed.mjs';

// Each stored pair contains the transformed weight and the value of
// exp(x) + exp(-x) at the symmetric nodes. The center occurs once.
const table = Array.from({ length: 32 }, (_, i) => {
  const t = i / 10;
  const u = (Math.sinh(t) * Math.PI) / 2;
  const x = 3 * Math.tanh(u);
  const weight = (0.3 * Math.cosh(t) * Math.PI) / 2 / Math.cosh(u) ** 2;
  const samples = i === 0 ? 1 : Math.exp(x) + Math.exp(-x);
  return Math.round(weight * 1e5) * 32768 + Math.round(samples * 1000);
});
const expected = [Math.round(1000 * (Math.exp(3) - Math.exp(-3)))];

export const tanhSinh = {
  pageid: 21261,
  revision: 420988,
  expected,
  js: `let total = 0;
let stop = 2;
for (let step = 1; step <= 5; step++) {
  total = 0;
  for (let i = 0; i < stop; i++) {
    let packed = 0;
    ${select('i', table).replaceAll('\n', '\n    ')}
    const weight = Math.trunc(packed / 32768);
    const values = packed % 32768;
    total += weight * values;
  }
  stop *= 2;
}
console.log(Math.trunc((total + 50000) / 100000));`,
  python: `sum = 0
i = 0
end = 2
while end <= 32:
    while i < end:
        packed = 0
        ${lookup('i', table).replaceAll('\n', '\n        ')}
        value = packed % 32768
        weight = packed // 32768
        contribution = weight * value
        sum = sum + contribution
        i = i + 1
    end = end * 2
rounded = sum + 50000
result = rounded // 100000
print(result)`,
};
