import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { derivedModules, rustPortPaths, sourcePaths } from './module-paths.mjs';
import { formatReport } from './report.mjs';
import { parseModule } from './source-obligations.mjs';
import { translateModule, translateSource } from './translate-source.mjs';

const root = new URL('../../', import.meta.url);
const translator = createGrammarTranslator();
const readSource = (path) => readFileSync(new URL(path, root), 'utf8');

function regenerate(write) {
  const outputs = [...derivedModules].map(([source, destination]) => {
    const text = readSource(source);
    const code = translateModule(text, parseModule(text, source), translator);
    if (code === undefined) {
      throw new Error(
        `${source} no longer translates as a complete Rust module`
      );
    }
    return { source, destination, code };
  });
  for (const { source, destination, code } of outputs) {
    const file = new URL(destination, root);
    if (write) {
      writeFileSync(file, code);
    } else if (!readFileSync(file).equals(Buffer.from(code))) {
      throw new Error(
        `${destination} differs from regenerated ${source}. Run node experiments/issue-32/self-translate.mjs --write-derived`
      );
    }
    console.log(`${source} → ${destination}`);
  }
}

function difference(provisional, source, port) {
  const compiled = spawnSync(
    'diff',
    [
      '-u',
      '--label',
      `generated/${source}`,
      '--label',
      port,
      provisional,
      fileURLToPath(new URL(port, root)),
    ],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }
  );
  if (compiled.error || ![0, 1].includes(compiled.status)) {
    throw (
      compiled.error ?? new Error(compiled.stderr || `diff failed for ${port}`)
    );
  }
  const patch = compiled.stdout;
  const lines = patch.split('\n').slice(2);
  return {
    patch,
    delta: {
      added: lines.filter((line) => line.startsWith('+')).length,
      removed: lines.filter((line) => line.startsWith('-')).length,
    },
  };
}

function writeArtifact(directory, path, text) {
  const location = join(directory, path);
  mkdirSync(dirname(location), { recursive: true });
  writeFileSync(location, text);
}

function auditFile(path, rustFiles, provisional, output) {
  const { code, ...finding } = translateSource(
    readSource(path),
    path,
    translator
  );
  if (code) {
    writeFileSync(provisional, code);
    if (output) {
      writeArtifact(output, `generated/${path}.rs`, code);
    }
  }
  const candidates = rustPortPaths(path, rustFiles).map((port) => {
    if (!code) {
      return { path: port };
    }
    const { patch, delta } = difference(provisional, path, port);
    if (output) {
      writeArtifact(output, `diffs/${path}/${port}.patch`, patch);
    }
    if (
      finding.status === 'module' &&
      !patch &&
      derivedModules.get(path) !== port
    ) {
      throw new Error(
        `Enroll the identical comparison in derivedModules: ${path} → ${port}`
      );
    }
    return { path: port, delta };
  });
  return { ...finding, candidates };
}

function audit(output) {
  if (output) {
    mkdirSync(output);
  }
  const scratch = mkdtempSync(join(tmpdir(), 'ut-self-translation-'));
  try {
    const rustFiles = new Set(sourcePaths(root, /\.rs$/u, 'rust/src'));
    rustFiles.add('common-library/common_library.rs');
    const provisional = join(scratch, 'output.rs');
    const files = sourcePaths(root, /\.(?:m?js|d\.m?ts)$/u, 'js/src').map(
      (file) => auditFile(file, rustFiles, provisional, output)
    );
    const paired = new Set(
      files.flatMap(({ candidates }) => candidates.map(({ path }) => path))
    );
    const rustOnly = [...rustFiles].filter((path) => !paired.has(path));
    if (output) {
      writeArtifact(
        output,
        'report.json',
        `${JSON.stringify({ files, rustOnly }, null, 2)}\n`
      );
    }
    process.stdout.write(formatReport(files, rustOnly));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  const args = process.argv.slice(2);
  if (!args.length || (args[0] === '--output' && args.length === 2)) {
    audit(args[1] && resolve(args[1]));
  } else if (
    args.length === 1 &&
    ['--check-derived', '--write-derived'].includes(args[0])
  ) {
    regenerate(args[0] === '--write-derived');
  } else {
    throw new Error(
      'Usage: node experiments/issue-32/self-translate.mjs [--output NEW_DIRECTORY | --check-derived | --write-derived]'
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
