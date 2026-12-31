import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareAgdaLibrary } from '../../examples/programs/agda-source.mjs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';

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
        '-i',
        '.',
        'Main.agda',
      ],
      { cwd, encoding: 'utf8' }
    );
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
const pages = fragment
  ? []
  : [4709, 8047, 11717, 10646, 11801, 18723, 18874, 18182, 18335, 796];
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
