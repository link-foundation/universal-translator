// Run with bun --smol experiments/issue-89/compile-and-golf.mjs.
// Check properties that matching standard output alone cannot establish.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function contract(page) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function run(source, stdout) {
  const bytes = execFileSync(process.execPath, ['--smol', '-e', source], {
    env: {},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.deepEqual(bytes, Buffer.from(stdout));
}

const calculation = contract(3157);
const factorial = calculation.runs[0].stdout;
const compiler = new Bun.Transpiler({
  loader: 'js',
  minify: { syntax: true },
});
assert.match(calculation.source, /10\*9\*8\*7\*6\*5\*4\*3\*2\*1/u);
const folded = compiler.transformSync(calculation.source);
assert.equal(folded.trim(), 'console.log(3628800);');
run(folded, factorial);

// Require a constant in the compiled Python code before executing that code.
const inspect = `
import dis, math, sys
code = compile(sys.stdin.read(), '<factorial>', 'exec')
instructions = list(dis.get_instructions(code))
assert any(i.opname == 'LOAD_CONST' and i.argval == math.factorial(10)
           for i in instructions)
assert not any('MULTIPLY' in i.opname or i.opname == 'BINARY_OP'
               for i in instructions)
exec(code)
`;
assert.equal(
  execFileSync('python3', ['-I', '-c', inspect], {
    encoding: 'utf8',
    input: calculation.sources.python,
  }),
  factorial
);

const golf = contract(14052);
assert.equal(golf.runs[0].stdout, 'Code Golf');
run(golf.source, golf.runs[0].stdout);
assert.equal(
  execFileSync('python3', ['-I', '-c', golf.sources.python], {
    encoding: 'utf8',
  }),
  golf.runs[0].stdout
);
const literal = "Bun.write(1,'Code Golf')";
const numeric = 'Bun.write(1,Buffer.of(67,111,100,101,32,71,111,108,102))';
assert.doesNotMatch(numeric, /['"`]/u);
for (const program of [literal, numeric]) {
  run(program, golf.runs[0].stdout);
  console.log(`${Buffer.byteLength(program)} bytes  ${program}`);
}
