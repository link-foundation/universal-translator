import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'test-anywhere';
import { prepareAgdaLibrary } from '../../examples/programs/agda-source.mjs';

it('stages Agda scalar and reference imports without incompatible interfaces', () => {
  const root = mkdtempSync(join(tmpdir(), 'agda-source-'));
  try {
    const stdlib = join(root, 'library');
    const src = join(stdlib, 'src');
    mkdirSync(join(src, 'Data/Nat'), { recursive: true });
    mkdirSync(join(src, 'IO/Primitive'), { recursive: true });
    for (const file of [
      'IO.agda',
      'IO/Primitive.agda',
      'IO/Primitive/Core.agda',
      'Level.agda',
      'IO/Primitive/Finite.agda',
      'Data/Nat/Base.agda',
      'Data/Nat/Base.agdai',
    ]) {
      writeFileSync(join(src, file), '');
    }
    for (const moduleName of ['IO', 'Data.Nat.Base', 'IO.Primitive']) {
      const cwd = join(root, moduleName);
      mkdirSync(cwd);
      prepareAgdaLibrary(
        cwd,
        `module Main where\nopen import ${moduleName}`,
        stdlib
      );
      expect(existsSync(join(cwd, 'IO/Primitive.agda'))).toBe(true);
      expect(existsSync(join(cwd, 'IO/Primitive/Core.agda'))).toBe(true);
      expect(existsSync(join(cwd, 'Level.agda'))).toBe(true);
      expect(existsSync(join(cwd, 'IO.agda'))).toBe(
        moduleName !== 'IO.Primitive'
      );
      expect(existsSync(join(cwd, 'Data/Nat/Base.agda'))).toBe(
        moduleName !== 'IO.Primitive'
      );
      expect(existsSync(join(cwd, 'Data/Nat/Base.agdai'))).toBe(false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
