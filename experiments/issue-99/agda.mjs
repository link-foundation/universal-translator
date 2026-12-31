import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareAgdaLibrary } from '../../examples/programs/agda-source.mjs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

function typeCheck(program) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-agda-'));
  try {
    prepareAgdaLibrary(
      cwd,
      program,
      process.env.AGDA_STDLIB ?? '/usr/share/agda-stdlib'
    );
    writeFileSync(join(cwd, 'Main.agda'), program);
    execFileSync(
      'agda',
      [
        '+RTS',
        '-M300m',
        '-K16m',
        '-RTS',
        '--no-libraries',
        ...(process.argv.includes('--haskell')
          ? ['--compile', '--ghc-dont-call-ghc']
          : []),
        '-i',
        '.',
        'Main.agda',
      ],
      { cwd, encoding: 'utf8' }
    );
    if (
      process.argv.includes('--haskell') &&
      program.includes('utDecimal ::')
    ) {
      const code = readFileSync(join(cwd, 'MAlonzo/Code/Main.hs'), 'utf8');
      assert.match(
        code,
        /import qualified Numeric[\s\S]+utDecimal :: Double -> String/u
      );
      assert.match(code, /T\.pack \. utDecimal/u);
      console.log('Verified decimal rendering in generated Haskell');
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

const translator = createTranslator();
const fragment = process.argv.includes('--fragment');
if (fragment) {
  const expression = 'x < 2';
  const statement = `if (${expression}) {return x;} return 3;`;
  const declaration = `function choose(x) {${statement}}`;
  let enclosing = translator.translate(
    `${declaration} console.log(choose(1));`,
    'javascript',
    'agda'
  );
  const program = enclosing;
  for (const input of [declaration, statement, expression]) {
    const term = translator
      .translateFragment(input, 'javascript', 'agda')
      .trim();
    assert.ok(enclosing.includes(term));
    assert.equal(
      translator.translateFragment(term, 'agda', 'javascript'),
      translator.translateFragment(input, 'javascript', 'javascript')
    );
    enclosing = term;
  }
  console.log(
    'Function, statement and expression match their enclosing Agda terms'
  );
  if (process.argv.includes('--type-check')) {
    typeCheck(program);
    console.log('Agda type checked all three in context');
  }
}
const selected = process.argv
  .slice(2)
  .filter((arg) => /^\d+$/u.test(arg))
  .map(Number);
const pages = fragment
  ? []
  : selected.length
    ? selected
    : [4709, 8047, 11717, 10646, 11801, 18723, 18874, 18182, 18335, 796];
const inputs = process.argv.includes('--independent')
  ? await loadContracts(await readCatalog(), {
      selected: pages.map((pageid) => ({ pageid })),
    })
  : null;
for (const page of pages) {
  const { source } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
      'utf8'
    )
  );
  try {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'agda',
    });
    if (!result.equivalent) {
      throw new Error(JSON.stringify(result.differences[0]));
    }
    console.log(page, 'read back');
    if (process.argv.includes('--type-check')) {
      typeCheck(result.translation);
      console.log(page, 'type checked');
      if (inputs) {
        typeCheck(inputs.get(page).sources.agda);
        console.log(page, 'independent input type checked');
      }
    }
  } catch (error) {
    process.exitCode = 1;
    console.error(
      page,
      error.message.slice(0, 650),
      error.stdout?.slice(-1200) ?? ''
    );
    if (error.stdout) {
      break;
    }
  }
}
