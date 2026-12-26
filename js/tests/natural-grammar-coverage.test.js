import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  checkDescription,
  checkText,
  naturalLanguage,
  naturalLanguageIds,
  readNatural,
} from '../src/index.js';
import { naturalCoverage } from '../../scripts/natural-grammar-coverage.mjs';

it('checks the captures of every active form including technical object operations', () => {
  for (const id of naturalLanguageIds()) {
    const { report, absent } = naturalCoverage(id);
    assert.deepEqual(absent, [], id);
    assert.ok(
      report.concepts.some(
        ({ production, concept }) =>
          production === 'object-call' && concept === 'MethodCall'
      )
    );
    assert.deepEqual(checkDescription(id), [], id);
  }
  const profile = naturalLanguage('english');
  const compiled = {
    ...profile.compiled,
    'object-call': profile.compiled['object-get'],
  };
  assert.throws(
    () => naturalCoverage('invalid', { ...profile, compiled }),
    /invalid captures for object-call/u
  );
});

function example(language, key, template) {
  const sentence = template
    .replace('{name}', 'x')
    .replace('{value}', '2')
    .replace('{variable}', 'x')
    .replace('{array}', 'xs');
  if (key !== 'for-each') {
    return sentence + language.sentenceEnd;
  }
  const body = language.templates['print-line'][0].replace('{value}', 'x');
  return `${sentence + language.blockEnd}\n  ${body}${language.sentenceEnd}`;
}

it('reads every controlled traversal and arithmetic update wording within its standard', () => {
  for (const id of naturalLanguageIds()) {
    const language = naturalLanguage(id);
    for (const key of ['increase', 'decrease', 'for-each']) {
      assert.ok(language.templates[key].length);
      for (const template of language.templates[key]) {
        const source = example(language, key, template);
        assert.deepEqual(checkText(source, id), [], id);
        const [statement] = readNatural(source, id).main.statements;
        if (key === 'for-each') {
          assert.equal(statement.kind, 'ForEach', id);
          assert.equal(statement.array.name, 'xs', id);
          assert.equal(statement.body.statements[0].kind, 'Print', id);
        } else {
          assert.equal(statement.kind, 'Assignment', id);
          assert.equal(
            statement.value.operator,
            key === 'increase' ? 'add' : 'subtract',
            id
          );
          assert.equal(statement.value.right.value, 2, id);
        }
      }
    }
  }
});
