// Decode the numeric fields emitted by the portable calendar programs.
import { readFileSync } from 'node:fs';

const page = Number(process.argv[2]);
const rows = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
const counts = {
  6046: 203,
  8020: 12,
  9457: 12,
  12720: 15,
  13654: 7,
  14030: 2,
  21609: 11,
  22193: 21,
};
if (rows.length !== counts[page]) {
  throw new Error('Expected a complete calendar result for the selected page');
}
const names = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
for (const [i, row] of rows.entries()) {
  if (page === 14030 || page === 13654) {
    if (!/^[0-6]$/u.test(row)) {
      throw new Error('Expected a weekday from Sunday (0) to Saturday (6)');
    }
    console.log(names[Number(row)]);
  } else if (page === 6046 && i >= rows.length - 2 && /^\d+$/u.test(row)) {
    console.log(
      i === rows.length - 2
        ? `${row} months`
        : `${row} years without a qualifying month`
    );
  } else if (page === 22193 && row === '0') {
    console.log('no such weekday');
  } else {
    const value =
      page === 6046 ? `${row}01` : page === 21609 ? row.padStart(8, '0') : row;
    const date = value.replace(/^(\d{4})(\d{2})(\d{2})$/u, '$1-$2-$3');
    if (
      !/^\d{8}$/u.test(value) ||
      new Date(date).toISOString().slice(0, 10) !== date
    ) {
      throw new Error('Invalid calendar output');
    }
    console.log(
      page === 6046
        ? date.slice(0, 7)
        : page === 21609
          ? date.split('-').reverse().join('/')
          : date
    );
  }
}
