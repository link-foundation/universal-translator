// H97.1 supplements the standalone, captured, local and alias probes with inline calls.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createTranslator } from '../../js/src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';
import {
  inputs,
  aliased,
  expected,
  literal,
  translate,
} from '../issue-89/regex-validator.mjs';

const source = `function valid(value: string): boolean {
  return ${literal}.test(value);
}`;
const boundaries = [
  ...Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)),
  'é',
  '\u2028',
  '\u2029',
  '😀',
  'e\u0301',
].flatMap((c) => [c, `${c}a`, `a${c}`]);
const samples = [...inputs, ...boundaries];
const results = [
  ...expected,
  ...boundaries.map((c) => /^[A-Za-z0-9_-]+$/u.test(c)),
];
const languages = createTranslator().languages();
const targets = profileIds(languages);
for (const target of targets) {
  const emitted = translate(source, 'typescript', target);
  const js = translate(emitted, target, 'javascript');
  const valid = runInNewContext(`${js}\nvalid`);
  assert.deepEqual(
    samples.map((c) => valid(c)),
    results,
    target
  );
  assert.throws(
    () => translate('const pattern =\n  /a/g;', 'typescript', target),
    /Unsupported regex literal \/a\/g .*line 2/u,
    target
  );
  // JavaScript and TypeScript preserve native regex operations without lowering.
  if (!['javascript', 'typescript'].includes(target.split('@')[0])) {
    for (const [call, diagnostic] of [
      [
        'receiver["test"](value)',
        /Unsupported regex computed property .*line 4/u,
      ],
      [
        'receiver.test(42)',
        /Unsupported regex test with non-text subject .*line 4/u,
      ],
    ]) {
      assert.throws(
        () =>
          translate(
            aliased.replace('receiver.test(value)', call),
            'typescript',
            target
          ),
        diagnostic,
        target
      );
    }
    assert.throws(
      () =>
        translate(aliased.replace('.test(', '.exec('), 'typescript', target),
      /Unsupported regex call receiver\.exec .*line 4/u,
      target
    );
  }
  console.log('ok', target);
}
console.log(
  languages.length,
  'languages',
  targets.length,
  'profiles',
  samples.length,
  'inputs each plus invalid literal on line 2'
);
