// Each batch shares a compilation unit. Names and executions are isolated.
// Pass the selected page through the environment to preserve the real argv.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { checkBatches, native } from './typed-batches.mjs';

let verified = 0;
checkBatches(['cpp'], 25, (batch) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-cpp-'));
  try {
    const headers = new Set(['#include <cstdlib>']);
    const cases = [];
    const programs = batch.map(({ entry: { pageid }, source }) => {
      const args = source.includes('int main()') ? '' : 'argc, argv';
      cases.push(
        `if (page == "${pageid}") return Page${pageid}::main(${args});`
      );
      const program = source.replace(/^#include .+$/gmu, (line) => {
        headers.add(line);
        return '';
      });
      return `namespace Page${pageid} {\n${program}}\n`;
    });
    const driver = `int main(int argc, char **argv) {
      const std::string page = std::getenv("UT_PAGE_ID");
      ${cases.join('\n')}
      return 1;
    }`;
    writeFileSync(
      join(cwd, 'batch.cpp'),
      [...headers, ...programs, driver].join('\n')
    );
    const exe = join(cwd, 'batch');
    run(
      'g++',
      [
        '-std=c++17',
        '-O0',
        '-ftrapv',
        '-D_GLIBCXX_ASSERTIONS',
        '-I',
        resolve('common-library'),
        'batch.cpp',
        '-o',
        exe,
      ],
      { cwd }
    );
    for (const {
      entry: { pageid },
      runs,
      source,
    } of batch) {
      const observe = (code, id, fixture) =>
        native(fixture, exe, [], {
          ...process.env,
          UT_PAGE_ID: String(pageid),
        });
      try {
        assertBehavior(observe, source, 'cpp', runs);
      } catch (cause) {
        throw new Error(`C++ page ${pageid}`, { cause });
      }
      verified++;
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
