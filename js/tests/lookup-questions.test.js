import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  createTranslator,
  formatMeta,
  translateQuestion,
  translateLive,
} from '../src/index.js';
import { runCli } from '../../bin/universal-translator.js';
import { parseLinks } from '../src/meta/links.js';

const translator = createTranslator();
const cpu = 'Which CPU your machine has?';
const gpu = 'Which GPU your machine has?';

it('passes the requested binding through the CLI and rejects unknown APIs', () => {
  const run = (api) => {
    let output = '';
    const status = runCli(
      ['translate', 'english', 'python', '--question-api', api],
      {
        read: () => cpu,
        write: (text) => {
          output += text;
        },
        stderr: (text) => {
          output += text;
        },
      }
    );
    return { status, output };
  };
  assert.deepEqual(run('model'), {
    status: 0,
    output: translateQuestion(cpu, 'python', { api: 'model' }),
  });
  assert.match(run('unknown').output, /Unknown questionApi/u);
});

describe('questions about data and system APIs', () => {
  it('round-trips model and system questions through every target', () => {
    for (const source of [cpu, gpu, 'What is account.name?']) {
      const meta = translator.toMeta(source, 'english');
      assert.match(formatMeta(meta), /question lookup/u);
      for (const { id } of [
        ...translator.languages(),
        ...translator.naturalLanguages(),
      ]) {
        const text = translator.fromMeta(meta, id);
        assert.ok(!text.includes('@m') && !text.includes('@f'), text);
        const description = translator.translate(text, id, 'english');
        assert.ok(description.includes(source), `${id} ${description}`);
        assert.deepEqual(translator.unsupportedConceptsOfMeta(meta, id), []);
      }
    }
  });
  it('explains each actual binding and rejects changed code', () => {
    const source = translator.translateFragment(cpu, 'english', 'python');
    assert.match(source, /\/proc\/cpuinfo/u);
    assert.match(
      translator.translate(source, 'python', 'english'),
      /no arguments.*Linux.*model name/u
    );
    assert.match(
      translator.translatePartial(gpu, 'english', 'javascript').text,
      /nvidia-smi/u
    );
    assert.throws(
      () =>
        translateQuestion(source.replace('cpuinfo', 'other'), 'english', {
          from: 'python',
        }),
      /Unknown lookup/u
    );
    assert.throws(
      () =>
        translateQuestion('What is account.name?', 'python', { api: 'bios' }),
      /No bios/u
    );
    assert.throws(
      () => translateQuestion(cpu, 'python', { path: 'x.y()' }),
      /model.field/u
    );
  });
  it('projects a named model using query standards', () => {
    for (const [to, expected] of Object.entries({
      json: '$.machine.cpu',
      yaml: '.machine.cpu',
      xml: '/machine/cpu/text()',
      graphql: 'query { machine { cpu } }',
      linq: 'from item in machine select item.cpu',
      sql: 'SELECT "cpu" FROM "machine";',
    })) {
      const query = translateQuestion(cpu, to);
      assert.equal(query.trim(), expected);
      assert.equal(
        translator.translatePartial(cpu, 'english', to, { fragment: true })
          .text,
        query
      );
      assert.ok(
        translator.translateFragment(query, to, 'english').includes(cpu)
      );
      assert.ok(
        translateQuestion(query, 'english', { from: to }).includes(cpu)
      );
    }
    const links = translateQuestion(cpu, 'lino');
    assert.equal(parseLinks(links).length, 1);
    assert.equal(
      translateQuestion(links, 'json', { from: 'links' }).trim(),
      '$.machine.cpu'
    );
  });
  it('keeps API selection and meta views in live fragment translations', async () => {
    const result = await translateLive({
      source: cpu,
      from: 'english',
      to: 'python',
      questionApi: 'model',
      execute: false,
    });
    assert.match(result.right, /def answer_machine_cpu\(data\)/u);
    assert.ok(
      result.views.every((view) => view.meta.includes('question lookup'))
    );
  });
  it('preserves the data source across queries and English explanations', () => {
    const selector = translator.translate(cpu, 'english', 'json');
    assert.match(
      translator.translate(selector, 'json', 'python'),
      /data\["machine"\]/u
    );
    for (const api of ['web', 'model', 'os']) {
      const original = translateQuestion(cpu, 'python', { api });
      const explanation = translator.translate(original, 'python', 'english');
      assert.equal(
        translator.translate(explanation, 'english', 'python'),
        original
      );
    }
  });
  it('executes model, program, web and system reads against controlled fixtures', () => {
    const python = translator.translate(cpu, 'english', 'python', {
      questionApi: 'model',
    });
    const fixture = [
      python,
      "assert answer_machine_cpu({'machine':{'cpu':'model'}}) == 'model'",
      translateQuestion(cpu, 'python'),
      'from unittest.mock import patch, mock_open',
      "with patch('builtins.open', mock_open(read_data='model name : unit\\n')):",
      "    assert answer_machine_cpu() == 'unit'",
      translateQuestion(gpu, 'python'),
      'def check_output(args, text):',
      "    assert args == ['nvidia-smi','--query-gpu=name','--format=csv,noheader'] and text",
      "    return 'driver\\n'",
      "assert answer_machine_gpu() == 'driver'",
      translateQuestion('What is the BIOS version of your machine?', 'python'),
      "with patch.object(Path, 'read_text', return_value='firmware\\n'):",
      "    assert answer_machine_bios() == 'firmware'",
    ].join('\n');
    if (!translationOnly) {
      execFileSync('python3', ['-c', fixture], { timeout: 5000 });
    }
    const js = [
      translateQuestion('What is account.balance?', 'javascript', {
        api: 'program',
      }),
      'if (answer_account_balance({account:{balance:()=>42}})!==42) throw Error();',
      translateQuestion(cpu, 'javascript', { api: 'web' }),
      "const fetch = async () => ({ok:true,json:async()=>({machine:{cpu:'unit'}})});",
      "if(await answer_machine_cpu('fixture')!=='unit') throw Error();",
    ].join('\n');
    if (!translationOnly) {
      execFileSync('node', ['--input-type=module', '-'], {
        input: js,
        timeout: 5000,
      });
    }
  });
});

it('uses the same fragment writer for grouped and sequential Meta', () => {
  for (const representation of ['dictionary', 'sequence']) {
    const meta = translator.toMeta(cpu, 'english', { representation });
    for (const target of ['python', 'jsonpath', 'sql', 'rattle', 'lino']) {
      const options = { questionApi: 'model' };
      assert.equal(
        translator.fromMeta(meta, target, {
          ...options,
          from: 'english',
          fragment: true,
        }),
        translator.translateFragment(cpu, 'english', target, options)
      );
    }
  }
});

it('retains the answering interface through localized questions and explanations', () => {
  for (const [language, processor, adapter, selector] of [
    [
      'spanish',
      '¿Qué procesador tiene tu equipo?',
      '¿Qué tarjeta gráfica tiene tu equipo?',
      '¿Cuál es el valor de user.idNumber?',
    ],
    [
      'german',
      'Welchen Prozessor hat dein Computer?',
      'Welche Grafikkarte hat dein Computer?',
      'Welchen Wert hat user.idNumber?',
    ],
    [
      'french',
      'Quel processeur équipe votre ordinateur ?',
      'Quelle carte graphique équipe votre ordinateur ?',
      'Quelle est la valeur de user.idNumber ?',
    ],
  ]) {
    assert.equal(
      translator.translate(selector, language, 'jsonpath'),
      '$.user.idNumber\n'
    );
    for (const [question, target, api, marker] of [
      [processor, 'python', 'os', '/proc/cpuinfo'],
      [processor, 'javascript', 'os', 'Node.js'],
      [processor, 'python', 'web', 'HTTP'],
      [processor, 'python', 'program', 'API'],
      [processor, 'python', 'model', 'machine.cpu'],
      [adapter, 'python', 'driver', 'nvidia-smi'],
      [adapter, 'graphql', 'auto', 'graphql'],
    ]) {
      const code = translator.translate(question, language, target, {
        questionApi: api,
      });
      const explanation = translator.translate(code, target, language);
      assert.ok(explanation.includes(marker), explanation);
      assert.equal(translator.translate(explanation, language, target), code);
      assert.throws(
        () =>
          translateQuestion(`${explanation.trimEnd()}!`, target, {
            from: language,
          }),
        /Unknown lookup/u
      );
    }
  }
});

it('keeps the data source and selector through every natural profile', () => {
  const examples = [
    ...['model', 'web', 'program', 'os'].map((api) => [
      'python',
      translateQuestion(cpu, 'python', { api }),
    ]),
    ['javascript', translateQuestion(cpu, 'javascript')],
    ['python', translateQuestion(gpu, 'python')],
    [
      'python',
      translateQuestion('What is account.userID?', 'python', { api: 'web' }),
    ],
    ...['json', 'yaml', 'xml', 'graphql', 'sql', 'links', 'linq'].map((id) => [
      id,
      translateQuestion(cpu, id),
    ]),
  ];
  for (const { id } of translator.naturalLanguages()) {
    for (const [from, source] of examples) {
      const explanation = translateQuestion(source, id, { from });
      assert.equal(
        translateQuestion(explanation, from, { from: id }),
        source,
        id
      );
      assert.equal(
        translateQuestion(explanation, 'english', { from: id }),
        translateQuestion(source, 'english', { from }),
        id
      );
    }
  }
});

it('composes nested field questions, functions and balanced projections', () => {
  const question = 'What is the name of the owner of the account?';
  const path = 'account.owner.name';
  for (const [to, expected] of Object.entries({
    json: '$.account.owner.name',
    yaml: '.account.owner.name',
    xml: '/account/owner/name/text()',
    graphql: 'query { account { owner { name } } }',
    linq: 'from item in account select item.owner.name',
    sql: `SELECT json_extract("account", '$.owner.name') FROM "data";`,
    rust: 'fn answer_account_owner_name(get: impl Fn(&str, &str) -> String) -> String { get("account.owner", "name") }',
  })) {
    const source = translator.translate(question, 'english', to);
    assert.equal(source.trim(), expected);
    assert.equal(translator.translate(source, to, 'json'), `$.${path}\n`);
  }
  const deep = 'account.a.b.c.d.e.f.userID';
  const original = `What is ${deep}?`;
  for (const { id } of [
    ...translator.languages(),
    ...translator.naturalLanguages(),
  ]) {
    const text = translator.translate(original, 'english', id);
    assert.equal(translator.translate(text, id, 'json'), `$.${deep}\n`, id);
  }
  for (const api of ['model', 'web', 'program']) {
    const source = translateQuestion(original, 'typescript', { api });
    for (const { id } of translator.naturalLanguages()) {
      const explanation = translateQuestion(source, id, { from: 'typescript' });
      assert.equal(
        translateQuestion(explanation, 'typescript', { from: id }),
        source,
        id
      );
    }
  }
});

it('rejects inconsistent repeated steps, unsafe intermediate keys and overlong paths', () => {
  const code = translateQuestion('What is account.owner.name?', 'typescript');
  for (const [from, text] of [
    ['typescript', code.replace('owner:', 'other:')],
    ['typescript', code.replace('owner.name', 'other.name')],
    ['typescript', code.replace('account_owner', 'account_other')],
    ['graphql', 'query { account { owner { name } }'],
    ['json', '$.account.constructor.name'],
    ['json', '$.account.prototype.name'],
    ['english', 'What is a.b.c.d.e.f.g.h.i?'],
    ['english', 'What is account..name?'],
  ]) {
    assert.throws(
      () => translateQuestion(text, 'python', { from }),
      /Unknown lookup/u
    );
  }
});

it('executes nested model and getter functions on independent fixtures', () => {
  if (translationOnly) {
    return;
  }
  const question = 'What is account.owner.profile.userID?';
  const sql = translateQuestion(question, 'sql');
  execFileSync(
    'python3',
    [
      '-c',
      `import json, sqlite3, sys
db = sqlite3.connect(':memory:')
db.execute('CREATE TABLE data (account TEXT)')
rows = [{'owner': {'profile': {'userID': i}}} for i in (91, '007', None)]
db.executemany('INSERT INTO data VALUES (?)', [(json.dumps(row),) for row in rows])
assert db.execute(sys.stdin.read()).fetchall() == [(91,), ('007',), (None,)]`,
    ],
    { input: sql }
  );
  const python = translateQuestion(question, 'python');
  execFileSync('python3', [
    '-c',
    [
      python,
      "assert answer_account_owner_profile_userID({'account': {'owner': {'profile': {'userID': 91}}}}) == 91",
    ].join('\n'),
  ]);
  const program = translateQuestion(question, 'javascript', { api: 'program' });
  execFileSync('node', ['--input-type=module', '-'], {
    input: [
      program,
      'const api = { account: { owner: { profile: { userID: () => 19 } } } };',
      'if (answer_account_owner_profile_userID(api) !== 19) throw Error();',
    ].join('\n'),
  });
});

it('retains an explicit argument when the first translation is an explanation', () => {
  for (const source of [cpu, 'What is account.owner.userID?']) {
    for (const api of ['model', 'program', 'web']) {
      const python = translateQuestion(source, 'python', { api });
      for (const { id } of translator.naturalLanguages()) {
        const text = translateQuestion(source, id, { api });
        assert.equal(
          text,
          translateQuestion(python, id, { from: 'python' }),
          id
        );
        for (const target of ['javascript', 'python', 'typescript']) {
          assert.equal(
            translateQuestion(text, target, { from: id }),
            translateQuestion(source, target, { api }),
            `${id} to ${target} via ${api}`
          );
        }
      }
    }
  }
});

it('honors selected inputs on natural return and rejects incompatible interfaces', () => {
  const code = translateQuestion(cpu, 'python');
  const describe = (questionApi) =>
    translator.translate(code, 'python', 'french', { questionApi });
  assert.equal(
    describe('os'),
    translateQuestion(code, 'french', { from: 'python' })
  );
  assert.match(describe('os'), /Linux/u);
  assert.match(describe('web'), /HTTP/u);
  assert.throws(() => describe('driver'), /No driver binding/u);
  assert.throws(
    () => translateQuestion(cpu, 'jsonpath', { api: 'web' }),
    /No web binding/u
  );
  assert.equal(
    translateQuestion(cpu, 'jsonpath', { api: 'model' }),
    '$.machine.cpu\n'
  );
});

it('executes the three reconstructed argument kinds without network access', () => {
  const fixture = [];
  for (const [api, argument, value] of [
    ['model', '{account:{owner:{userID:11}}}', 11],
    ['program', '{account:{owner:{userID:()=>17}}}', 17],
    ['web', '"fixture"', 23],
  ]) {
    const description = translateQuestion(
      'What is account.owner.userID?',
      'japanese',
      { api }
    );
    const code = translateQuestion(description, 'javascript', {
      from: 'japanese',
    });
    fixture.push(`{
      ${code}
      if (await answer_account_owner_userID(${argument}) !== ${value}) throw Error('${api}');
    }`);
  }
  if (!translationOnly) {
    execFileSync(
      'node',
      ['--max-old-space-size=192', '--input-type=module', '-'],
      {
        input: [
          'const fetch = async url => ({ok:url==="fixture",json:async()=>({account:{owner:{userID:23}}})});',
          ...fixture,
        ].join('\n'),
      }
    );
  }
});

it('rebinds query projections and explains native APIs before a code target is known', () => {
  const field = 'What is account.owner.userID?';
  for (const dialect of [
    'json',
    'yaml',
    'xml',
    'graphql',
    'sql',
    'links',
    'linq',
  ]) {
    const projection = translateQuestion(field, dialect);
    const text = translateQuestion(projection, 'spanish', {
      from: dialect,
      api: 'web',
    });
    assert.equal(
      translateQuestion(text, 'python', { from: 'spanish' }),
      translateQuestion(field, 'python', { api: 'web' }),
      dialect
    );
  }
  for (const [path, api] of [
    ['machine.cpu', 'os'],
    ['machine.gpu', 'driver'],
    ['machine.bios', 'bios'],
    ['program.version', 'program'],
  ]) {
    const question = `What is ${path}?`;
    const code = translateQuestion(question, 'javascript', { api });
    assert.equal(
      translateQuestion(question, 'english', { api }),
      translateQuestion(code, 'english', { from: 'javascript' })
    );
  }
});
