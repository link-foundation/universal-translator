import { scannerSource } from './grammar-cache.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatTreeSitterCoverage,
  importTreeSitterData,
  readTreeSitterData,
  readTreeSitterMapping,
  treeSitterCoverage,
} from '../js/src/grammar/index.js';

const read = (file) => readFileSync(file, 'utf8');
const writeJson = (file, value) =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function readData(directory) {
  return readTreeSitterData(
    read(join(directory, 'grammar.lino')),
    read(join(directory, 'node-types.lino'))
  );
}

function runTreeSitter(directory, args) {
  const command = process.env.TREE_SITTER_BIN || 'tree-sitter';
  const result = spawnSync(command, args, { cwd: directory, stdio: 'inherit' });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args[0]} failed (${result.signal ?? result.status})`
    );
  }
}

async function build(language, destination) {
  const data = fileURLToPath(new URL('../data/grammars/', import.meta.url));
  const sources = JSON.parse(read(join(data, 'sources.json')));
  if (!Object.hasOwn(sources, language)) {
    throw new Error(`Unknown bundled grammar ${language}`);
  }
  const directory = join(data, language);
  const { grammar } = readData(directory);
  const output = resolve(destination);
  const src = join(output, 'src');
  mkdirSync(src, { recursive: true });
  writeJson(join(src, 'grammar.json'), grammar);
  writeJson(join(output, 'tree-sitter.json'), {
    grammars: [{ name: language, scope: `source.${language}`, path: '.' }],
    metadata: { version: sources[language].version },
  });
  writeFileSync(join(src, 'scanner.c'), await scannerSource(language));
  runTreeSitter(output, ['generate', 'src/grammar.json']);
  runTreeSitter(output, ['build', '--wasm', '--output', `${language}.wasm`]);
}

function main([command, ...args]) {
  if (command === 'import' && args.length === 3) {
    const [grammarJson, nodeTypesJson, destination] = args;
    const { grammar, nodeTypes } = importTreeSitterData(
      read(grammarJson),
      read(nodeTypesJson)
    );
    mkdirSync(destination, { recursive: true });
    writeFileSync(join(destination, 'grammar.lino'), grammar);
    writeFileSync(join(destination, 'node-types.lino'), nodeTypes);
  } else if (command === 'export' && args.length === 2) {
    const [directory, destination] = args;
    const { grammar, nodeTypes } = readData(directory);
    mkdirSync(destination, { recursive: true });
    writeJson(join(destination, 'grammar.json'), grammar);
    writeJson(join(destination, 'node-types.json'), nodeTypes);
  } else if (command === 'coverage' && args.length === 1) {
    const [directory] = args;
    const { grammar } = readData(directory);
    const mapping = readTreeSitterMapping(
      grammar,
      read(join(directory, 'mapping.lino'))
    );
    process.stdout.write(
      formatTreeSitterCoverage(treeSitterCoverage(grammar, mapping))
    );
  } else if (command === 'build' && args.length === 2) {
    return build(...args);
  } else {
    throw new Error(`Usage: node scripts/tree-sitter-grammar.mjs <command> ...
  import <grammar.json> <node-types.json> <output-directory>
  export <data-directory> <output-directory>
  coverage <data-directory>
  build <javascript|python|rust> <output-directory>`);
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
