// Reproduce the pinned Rattle call_table.bzl and model.bzl transformation.
// Only the model files authenticated by Rattle's own lock enter its logic.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function modelFile(file, digest) {
  const source = readFileSync(file, 'utf8').replace(
    /^-- Copyright [^\n]*\n(?:--(?! SPDX-License-Identifier: | Modified by )[^\n]*\n)*-- (?:SPDX-License-Identifier: |Modified by )[^\n]*\n/u,
    ''
  );
  if (createHash('sha256').update(source).digest('hex') !== digest) {
    throw new Error(`Rattle model digest mismatch for ${file}`);
  }
  return source.replace(
    /(?<![\p{L}\p{N}_])X86(?:User)?\.(?=\p{Lu})/gu,
    'RattleCallTable.'
  );
}

export function callTable(root, dir) {
  const lock = readFileSync(join(root, 'logic/linux/table/model.lock'), 'utf8');
  const out = join(dir, 'RattleCallTable', 'src');
  const folders = new Map();
  for (const row of lock.trimEnd().split('\n')) {
    const match =
      /^([a-f0-9]{64}) {2}((?:x86|x86-user)\/antt\/X86(?:User)?\/([\w/]+)\.antt)$/u.exec(
        row
      );
    if (!match) {
      throw new Error('Malformed Rattle model lock');
    }
    const [, digest, path, module] = match;
    const source = modelFile(join(root, '../x86-model', path), digest);
    let parent = out;
    for (const name of module.split('/')) {
      if (!folders.has(parent)) {
        folders.set(parent, new Set());
      }
      folders.get(parent).add(`pub mod ${name}\n`);
      parent = join(parent, name);
    }
    mkdirSync(dirname(parent), { recursive: true });
    writeFileSync(`${parent}.antt`, source, { flag: 'wx' });
  }
  for (const [folder, children] of folders) {
    if (!existsSync(`${folder}.antt`)) {
      writeFileSync(join(folder, 'Lib.antt'), [...children].join(''), {
        flag: 'wx',
      });
    }
  }
  return out;
}
