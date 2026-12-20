// Exercise exact conversion where Number parsers can round a long string.
// Use BigInt to obtain independent decimal and radix representations.
import { runInNewContext } from 'node:vm';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };

const operation = (kind) =>
  runInNewContext(
    `${runtime.javascript[kind].replaceAll('@NAME@', 'convert')}\nconvert`
  );
const parse = operation('ParseIntegerRadix');
const write = operation('FormatIntegerRadix');
let checks = 0;
for (let base = 2; base <= 36; base++) {
  for (let offset = -5; offset < 200; offset++) {
    for (const sign of [-1, 1]) {
      const n = sign * (Number.MAX_SAFE_INTEGER - offset);
      const digits = BigInt(n).toString(base);
      const encoded = write(n, base);
      const decoded = parse(digits, base);
      if (
        encoded !== (offset < 0 ? '' : digits) ||
        decoded !== (offset < 0 ? 0 : n)
      ) {
        console.error({ base, n, digits, decoded, encoded });
        process.exitCode = 1;
        break;
      }
      checks++;
    }
    if (process.exitCode) {
      break;
    }
  }
}
console.log(`${checks} signed radix boundary pairs passed`);
