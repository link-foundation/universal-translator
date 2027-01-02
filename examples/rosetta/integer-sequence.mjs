// Page 6688. Iterate without buffering output. Number loses unit increments
// above MAX_SAFE_INTEGER. BigInt continues up to available memory and the
// engine's maximum BigInt size. Consume a finite prefix for a bounded demo.
export function* safeIntegers() {
  for (let n = 1; n <= Number.MAX_SAFE_INTEGER; n++) {
    yield n;
  }
}

export function* bigIntegers() {
  for (let n = 1n; ; n++) {
    yield n;
  }
}

if (import.meta.main) {
  const sequence = process.argv[2] === '--bigint' ? bigIntegers : safeIntegers;
  for (const n of sequence()) {
    console.log(String(n));
  }
}
