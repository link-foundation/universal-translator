// Pass UTF-8 bytes to one R process. Parse examples without evaluating them.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const samples = JSON.parse(
  readFileSync(
    new URL('../../data/grammars/r/scanner-samples.json', import.meta.url),
    'utf8'
  )
);
const input = samples.map(({ source }) => Buffer.from(source).toString('hex'));
const script = `
cat(R.version.string, "\\n", file = stderr())
for (hex in readLines("stdin", warn = FALSE)) {
  bytes <- raw()
  if (nchar(hex)) {
    starts <- seq(1, nchar(hex), by = 2)
    bytes <- as.raw(strtoi(substring(hex, starts, starts + 1), base = 16))
  }
  connection <- rawConnection(bytes)
  ok <- tryCatch({parse(file = connection, keep.source = TRUE); TRUE},
                  error = function(e) FALSE, finally = close(connection))
  cat(if (ok) "yes\\n" else "no\\n")
}
`;
const lines = execFileSync('Rscript', ['--vanilla', '-e', script], {
  encoding: 'utf8',
  input: `${input.join('\n')}\n`,
  stdio: ['pipe', 'pipe', 'inherit'],
})
  .trim()
  .split('\n');
assert.equal(lines.length, samples.length);
for (const [index, { feature, ok }] of samples.entries()) {
  const accepted = lines[index] === 'yes';
  console.log(JSON.stringify({ feature, ok, accepted }));
  if (accepted !== ok) {
    process.exitCode = 1;
  }
}
