import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { translateModule } from '../../experiments/issue-32/translate-source.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { createGrammarTranslator } from '../src/translator.js';
import {
  jvmArrayIndexProcedure,
  jvmArrayLengthProcedure,
} from '../src/formal/machine-reader-jvm-arrays.js';

const factory = (value) => `export function makeInfo() {
  return {
    items: ${value},
  };
}
`;

describe('exported record constructors through nested Links', () => {
  it('reconstructs both JVM array guards, including jump targets and bindings', async () => {
    const path = 'js/src/formal/machine-reader-jvm-arrays.js';
    const js = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const translator = createGrammarTranslator();
    const rs = translateModule(js, parseModule(js, path), translator);
    assert.ok(rs);
    const recovered = translateTextModule(rs, 'rust');
    assert.equal(recovered.output, js);
    assert.equal(recovered.profile, 'record-factory-export');
    assert.equal(auditSource(path, js, translator).profile, recovered.profile);
    const bindings = readModules(recovered.meta)[0].values;
    const mod = translationOnly
      ? undefined
      : await import(
          `data:text/javascript;base64,${Buffer.from(recovered.output).toString('base64')}`
        );
    // The literal record profile cannot use a helper call or a spread. Keep
    // the two independent lower-bound checks in sync across both translations.
    assert.deepEqual(
      jvmArrayIndexProcedure().code.slice(0, 7),
      jvmArrayLengthProcedure().code.slice(0, 7)
    );
    for (const [name, procedure] of [
      ['jvm-array-index', jvmArrayIndexProcedure],
      ['jvm-array-length', jvmArrayLengthProcedure],
    ]) {
      const fn = bindings.find(
        (item) => item.values[0].id === `${name}-procedure`
      );
      const fields = fn.values[1].values;
      assert.equal(fields[0].values[1].id, 'Name');
      assert.equal(fields[0].values[1].values[0].id, name);
      const code = fields.at(-1).values[1];
      assert.equal(code.id, 'ArrayLiteral');
      assert.equal(code.values.length, procedure().code.length);
      if (!translationOnly) {
        const changed = mod[procedure.name]();
        changed.code[0][1] = 9;
        assert.deepEqual(mod[procedure.name](), procedure());
      }
    }
  });

  it('retains signed integers, booleans, empty arrays and text, including Rust syntax in text', () => {
    for (const value of [
      "['💡', -2, false, '']",
      '[]',
      "'Value::List(vec![])'",
    ]) {
      const js = factory(value);
      const forward = translateTextModule(js, 'javascript');
      assert.ok(forward);
      assert.equal(translateTextModule(forward.output, 'rust').output, js);
      assert.equal(
        translateTextModule(
          forward.output.replace('Value::Record', 'danger'),
          'rust'
        ),
        undefined
      );
      assert.equal(
        translateTextModule(`${forward.output}fn effect() {}\n`, 'rust'),
        undefined
      );
    }
  });

  it('rejects holes, calls, free variables, prototype keys, duplicate fields and unsafe numeric values', () => {
    for (const value of [
      '[1,, 2]',
      'effect()',
      'external',
      'makeInfo',
      '0.5',
      '-0',
      '9007199254740992',
      '1,\n    items: 2',
    ]) {
      assert.equal(
        translateTextModule(factory(value), 'javascript'),
        undefined
      );
    }
    for (const name of ['__proto__', '[computed]', 'get name()']) {
      assert.equal(
        translateTextModule(
          factory('true').replace('items', name),
          'javascript'
        ),
        undefined
      );
    }
  });
});

describe('ordered record exports and key snapshots', () => {
  it('reconstructs every machine target field, including reserved property names and quotes', async () => {
    const path = 'js/src/formal/machine-targets.js';
    const js = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const rust = translateTextModule(js, 'javascript');
    assert.equal(rust?.profile, 'record-key-export');
    assert.ok(
      rust.output.includes(
        'pub fn supports_machine_array_parameters(target: &str)'
      )
    );
    const recovered = translateTextModule(rust.output, 'rust');
    assert.equal(recovered.meta, rust.meta);
    assert.equal(recovered.output, js);
    assert.equal(
      auditSource(path, js, createGrammarTranslator()).status,
      'roundtrip'
    );
    if (!translationOnly) {
      const original = await import('../src/formal/machine-targets.js');
      const mod = await import(
        `data:text/javascript;base64,${Buffer.from(recovered.output).toString('base64')}`
      );
      assert.deepEqual(mod.machineTargets, original.machineTargets);
      assert.deepEqual(mod.machineTargetIds, original.machineTargetIds);
      mod.machineTargets.other = {};
      assert.equal(mod.supportsMachineArrayParameters('other'), false);
      mod.machineTargetIds.push('other');
      assert.equal(mod.supportsMachineArrayParameters('other'), true);
    }
    for (const bad of [
      js.replace(
        'Object.keys(machineTargets)',
        'Object.values(machineTargets)'
      ),
      js.replace(
        'machineTargetIds.includes(target)',
        'machineTargetIds.includes("wat")'
      ),
      js.replace('machineTargetIds.includes(target)', 'ids.includes(target)'),
      js.replace('nasm: {', '__proto__: {'),
      js.replace('nasm: {', 'gas: {'),
    ]) {
      assert.equal(translateTextModule(bad, 'javascript'), undefined);
    }
    assert.equal(
      translateTextModule(rust.output.replace('.any(', '.all('), 'rust'),
      undefined
    );
  });

  it('resolves table dependencies without assuming a specific exported name', () => {
    const source = `export const records = {
  test: { value: 5, flag: true },
  next: { value: 1, flag: false },
};

export const keys = Object.keys(records);

export const contains = (key) =>
  keys.includes(key);
`;
    const result = translateTextModule(source, 'javascript');
    assert.ok(result.output.includes('.any(|candidate| candidate == key)'));
    assert.equal(translateTextModule(result.output, 'rust').output, source);
    const renamed = source.replaceAll('(key)', '(candidate)');
    assert.ok(
      translateTextModule(renamed, 'javascript').output.includes(
        '.any(|entry| entry == candidate)'
      )
    );
  });
});
