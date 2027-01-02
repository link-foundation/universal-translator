import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  catalog,
  compileQuestions,
  recognize,
  render,
} from '../src/questions/catalog.js';
import { parseLinks } from '../src/meta/links.js';
import { questionSource } from '../src/questions/source.js';
import { translateQuestion } from '../src/questions/lookup.js';

it('embeds the same indented document as Rust', () => {
  assert.equal(
    questionSource,
    readFileSync('data/translation/questions.lino', 'utf8')
  );
});

describe('recursive question grammar', () => {
  it('keeps global identities distinct from local reference heads', () => {
    const names = new Set();
    const applications = new Map();
    function visit({ id, values }) {
      if (id === null) {
        const [head] = values;
        assert.ok(head.id && !head.values.length);
        applications.set(head.id, (applications.get(head.id) ?? 0) + 1);
      } else if (values.length) {
        assert.ok(!names.has(id), id);
        names.add(id);
      }
      values.forEach(visit);
    }
    parseLinks(questionSource).forEach(visit);
    for (const id of [
      'literal',
      'slot',
      'python',
      'targets',
      'syntax-choice',
    ]) {
      assert.ok(applications.get(id) > 1, id);
      assert.ok(!names.has(id), id);
    }
    for (const id of ['model-name', 'interrogative', 'node-cpu']) {
      assert.ok(names.has(id), id);
    }
    for (const [before, after] of [
      ['slot model', 'slot: model'],
      ['python python-model', 'python: python-model'],
      ['node-cpu:', 'answer:'],
      ['interrogative:', 'model-field:'],
      ['literal processor', 'literal: processor'],
      ['model-field: model-name', 'model-field model-name'],
    ]) {
      const bad = questionSource.replace(before, after);
      assert.notEqual(bad, questionSource);
      assert.throws(() => compileQuestions(bad));
    }
  });

  it('resolves even unused definitions and checks semantic roles', () => {
    for (const [before, after] of [
      ['model-field: model-name', 'model-field: missing'],
      ['model-field: model-name', 'model-field: answer'],
      ['    Call', '    MissingKind'],
      ['slot model', 'slot binding'],
      ['repeat name-step', 'repeat field-name'],
      ['repeat name-step', 'repeat selector'],
      ['sql sql-nested', 'json sql-nested'],
      ['arabic.web arabic.program', 'arabic.program'],
      ['thai.model thai.query', 'thai.model hindi.query'],
      [
        'source.linux-bios-details firmware-file',
        'source.linux-bios-details selector',
      ],
      ['python python-model', 'python answer'],
      ['os node-cpu', 'os unknown-binding'],
      ['path machine.cpu', 'path unknown.model'],
      ['machine.cpu processor-question', 'machine.cpu missing-reading'],
      ['    Name', '    Name\n      unused: dangling'],
    ]) {
      const altered = questionSource.replace(before, after);
      assert.notEqual(altered, questionSource);
      assert.throws(() => compileQuestions(altered));
    }
  });

  it('requires complete unambiguous target tables and valid reverse selectors', () => {
    for (const [before, after] of [
      ['arabic arabic-description', 'arbaic arabic-description'],
      ['lino links', 'line links'],
      ['os node-cpu', 'device node-cpu'],
      ['    blood blood-model\n', ''],
      ['linq linq-queries', 'linqq linq-queries'],
      ['    web\n', '    network\n'],
      ['ruby ruby-linux-cpu', 'javascript ruby-linux-cpu'],
    ]) {
      const altered = questionSource.replace(before, after);
      assert.notEqual(altered, questionSource);
      assert.throws(
        () => compileQuestions(altered),
        /Invalid question|Ambiguous question/u
      );
    }
    for (const source of [
      '$.constructor.name',
      '$.account.prototype',
      '$.K.name',
      '$.123.name',
    ]) {
      assert.equal(recognize(catalog.queries.jsonpath, source), undefined);
    }
  });

  it('round-trips every system and service binding through its explanation', () => {
    for (const { code, path = 'account.name' } of [
      ...catalog.bindings,
      ...Object.values(catalog.services),
    ]) {
      for (const [target, rule] of Object.entries(code)) {
        const original = render(rule, path);
        for (const from of Object.keys(catalog.natural)) {
          const explanation = translateQuestion(original, from, {
            from: target,
          });
          assert.equal(
            translateQuestion(explanation, target, { from }).trim(),
            original
          );
        }
      }
    }
  });

  it('shares projection, call and response semantics through nested references', () => {
    const body = catalog.services.web.code.javascript.children.at(-1);
    assert.equal(body.kind, 'Block');
    assert.equal(body, catalog.services.web.code.typescript.children.at(-1));
    const result = body.children.find((part) => part.kind === 'Return');
    const member = result.children.find(
      (part) => part.kind === 'RecordFieldRead'
    );
    assert.equal(member.children.at(-1).id, 'selector');
    assert.equal(render(member, 'article.title'), '.article.title');
    const program = catalog.services.program.code.python;
    const source = render(program, 'article.title');
    assert.equal(recognize(program, source), 'article.title');
    assert.equal(
      recognize(
        program,
        source.replace('api.article.title', 'api.other.title')
      ),
      undefined
    );
  });

  it('composes all device variants and follows a changed lexical definition', () => {
    assert.equal(catalog.readings.size, 304);
    for (const [phrase, path] of catalog.readings) {
      assert.equal(translateQuestion(phrase, 'jsonpath'), `$.${path}\n`);
    }
    const changed = compileQuestions(
      questionSource.replace('literal processor', 'literal chip')
    );
    assert.equal(
      changed.readings.get('what chip model does your computer have?'),
      'machine.cpu'
    );
    assert.equal(changed.readings.has('what processor do i have?'), false);
  });
});

it('reads native device and case-sensitive field questions in every localized grammar', () => {
  for (const from of Object.keys(catalog.natural)) {
    if (from === 'english') {
      continue;
    }
    for (const path of ['machine.cpu', 'machine.gpu', 'user.idNumber']) {
      const role = path === 'user.idNumber' ? 'question' : path;
      const source = render(catalog.phrases[`${from}.${role}`], path);
      assert.equal(
        translateQuestion(source, 'json', { from }),
        `$.${path}\n`,
        from
      );
    }
  }
});
