// Translate each compile unit. AnTT modules keep their paths and contents
// because the compiler derives their names from their location in the crate.
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { createTranslator } from '../js/src/index.js';
import { crateRoot } from './rattle-crate.mjs';

const isModule = (name) => /\.(?:rt|rs)$/u.test(name);

function crateInputs(root) {
  const flat = dirname(crateRoot(root).source) === root;
  const folders = [''];
  const inputs = [];
  for (const folder of folders) {
    for (const entry of readdirSync(join(root, folder), {
      withFileTypes: true,
    })) {
      const path = join(folder, entry.name);
      if (
        !folder &&
        !(flat && isModule(entry.name)) &&
        !['src', 'proofs', 'specs', 'lemmas', 'BUILD.bazel'].includes(
          entry.name
        )
      ) {
        continue;
      }
      if (entry.isDirectory()) {
        folders.push(path);
      } else if (entry.isFile()) {
        inputs.push(path);
      } else {
        throw new Error(
          `Expected a regular Rattle project file or directory at ${path}`
        );
      }
    }
  }
  return inputs;
}

export function translateRattleProject(source, destination) {
  const root = realpathSync(source);
  const output = join(
    realpathSync(dirname(destination)),
    basename(destination)
  );
  const path = relative(root, output);
  if (!isAbsolute(path) && path.split(sep)[0] !== '..') {
    throw new Error('Choose a new output directory outside the source crate');
  }
  const inputs = crateInputs(root);
  const translator = createTranslator();
  // Exclusive creation keeps an existing output safe on failure.
  mkdirSync(output);
  try {
    for (const file of inputs) {
      const input = join(root, file);
      const target = join(output, file);
      mkdirSync(dirname(target), { recursive: true });
      if (
        isModule(file) &&
        (dirname(file) === '.' || file.startsWith(`src${sep}`))
      ) {
        const code = readFileSync(input, 'utf8');
        try {
          writeFileSync(target, translator.translate(code, 'rattle', 'rattle'));
        } catch (error) {
          throw new Error(`${file} — ${error.message}`, { cause: error });
        }
      } else {
        copyFileSync(input, target);
      }
    }
  } catch (error) {
    rmSync(output, { recursive: true, force: true });
    throw error;
  }
}
