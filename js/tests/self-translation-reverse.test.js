import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { derivedModules } from '../../experiments/issue-32/module-paths.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { translateModule } from '../../experiments/issue-32/translate-source.mjs';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { scanInputs } from '../../experiments/issue-57-session/scan-inputs.mjs';
import { blockCommentEnd } from '../src/translation/comment-syntax.js';
import { checkDefinitions, parseLinks } from '../src/meta/links.js';
import {
  arithmeticParser,
  convertArithmetic,
  upstreamArithmetic,
} from '../../experiments/issue-57-session/arithmetic.mjs';
import {
  parseGrammarLinks,
  renderGrammarLinks,
} from '../src/grammar/engine.js';
import {
  reverseStaticModule,
  arithmeticExports,
  inputs,
} from '../../experiments/issue-57-session/self-translation.mjs';

import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const forward = (source, path = 'module.js') =>
  translateModule(source, parseModule(source, path), translator);
const reverse = (source, path) =>
  reverseStaticModule(source, translator) ??
  translateTextModule(source, 'rust', path)?.output;
const load = (source) =>
  import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );

it('preserves embedded graph bytes and checks the include path before deriving a module', () => {
  const js = 'js/src/questions/source.js';
  const rust = derivedModules.get(js);
  const source = read(js);
  const asset = read('data/translation/questions.lino');
  const derived = translateTextModule(source, 'javascript', js);
  const restored = translateTextModule(derived.output, 'rust', rust);
  assert.equal(derived.meta, restored.meta);
  assert.equal(restored.output, source);
  assert.equal(
    translateTextModule(source, 'javascript', js, () => asset.trimEnd()),
    undefined
  );
  assert.equal(
    translateTextModule(
      derived.output.replace('include_str!("../../../', 'include_str!("../../'),
      'rust',
      rust
    ),
    undefined
  );
  assert.equal(
    translateTextModule(`${source}anotherCall();\n`, 'javascript', js),
    undefined
  );
});

async function compareRecoveredExports(js, recovered) {
  const original = await import(new URL(js, root).href);
  const actual = await load(
    recovered.replace(
      /^((?:import|export) .+) from '(\.{1,2}\/[^']+)'/gmu,
      (_, bindings, specifier) =>
        `${bindings} from '${new URL(specifier, new URL(js, root)).href}'`
    )
  );
  assert.deepEqual(Object.keys(actual), Object.keys(original));
  for (const name of Object.keys(original)) {
    if (name === 'codeTaskFrequency' || name === 'readingCounts') {
      const inputs =
        name === 'codeTaskFrequency'
          ? [['javascript'], ['constructor']]
          : [
              ['russian', 'мира', ['concept:peace', 'concept:world']],
              ['russian', 'мир', ['unknown']],
            ];
      for (const args of inputs) {
        assert.deepEqual(actual[name](...args), original[name](...args));
      }
      continue;
    }
    if (name === 'blockCommentEnd') {
      for (const [prefix, input, open, close, nested, strings] of scanInputs) {
        const args = [
          prefix + input,
          prefix.length,
          [open, close],
          nested,
          strings,
        ];
        assert.deepEqual(actual[name](...args), original[name](...args));
      }
      continue;
    }
    if (name === 'markImprecision') {
      const node = { kind: 'Number', type: 'integer' };
      const input = {
        kind: 'ArrayLiteral',
        items: [
          { ...node, value: 1.5 },
          { ...node, value: Number.MAX_SAFE_INTEGER + 1 },
          { ...node, value: 3 },
          { ...node, value: 1.5, imprecision: 'ambiguous' },
        ],
      };
      assert.deepEqual(actual[name](input), original[name](input));
      continue;
    }
    if (typeof original[name] === 'function') {
      assert.ok(['splitVersion', 'questionKey', 'answerKey'].includes(name));
      for (const text of [
        '',
        'python',
        '@',
        '@2',
        'python@',
        'a@@b',
        '語🌿@Д@5',
      ]) {
        assert.deepEqual(actual[name](text), original[name](text));
      }
      continue;
    }
    assert.deepEqual(actual[name], original[name]);
    assert.ok(Object.isFrozen(actual[name]));
  }
}

describe('bidirectional engine translation', () => {
  it('runs the JS recovered from each independent Rust module and regenerates both ways', async () => {
    for (const [js, rs] of derivedModules) {
      const recovered = reverse(read(rs), rs);
      if (!translationOnly) {
        await compareRecoveredExports(js, recovered);
      }
      assert.equal(forward(recovered, js), read(rs));
      assert.equal(reverse(forward(read(js), js), rs), recovered);
    }
  });

  it('only resolves registered re-exports and consistent prefix bindings', () => {
    assert.equal(forward(read('js/src/meta/questions.js')), undefined);
    assert.equal(reverse(read('rust/src/meta/question_keys.rs')), undefined);
    const source = 'export const tagValue = (value) => `pre-${value}`;\n';
    assert.equal(reverse(forward(source)), source);
    assert.throws(
      () => forward(source.replace('${value}', '${other}')),
      /Inconsistent/
    );
    assert.equal(forward(source.replace('pre-', '${other}')), undefined);
  });

  it('resolves re-export aliases and rejects a mismatched dependency in either direction', () => {
    const js = 'js/src/meta/questions.js';
    const rust = derivedModules.get(js);
    for (const [path, language] of [
      [js, 'javascript'],
      [rust, 'rust'],
    ]) {
      const source = read(path);
      const wrong = (file) =>
        file.endsWith('.rs')
          ? read(file).replace('"type"', '"wrong"')
          : read(file);
      assert.equal(
        translateTextModule(source, language, path, wrong),
        undefined
      );
    }
    const input = read(js).replace('questionAspects', 'exportedFields');
    const output = read(rust).replace('QUESTION_ASPECTS', 'EXPORTED_FIELDS');
    assert.equal(forward(input, js), output);
    assert.equal(reverse(output, rust), input);
    assert.throws(
      () => reverse(output.replace('EXPORTED_FIELDS', 'ANSWER_KEY'), rust),
      /Duplicate text binding/u
    );
  });

  it('preserves string values and rejects changed bounds, expressions and extra items', async () => {
    const rust = forward(
      String.raw`export const WORDS = Object.freeze(['\u0000', 'a"b', '\u{1f680}']);`
    );
    const js = reverse(rust);
    assert.ok(js);
    if (!translationOnly) {
      assert.deepEqual((await load(js)).WORDS, ['\u0000', 'a"b', '\u{1f680}']);
    }
    for (const invalid of [
      `//! comment\u2028run()\n${rust}`,
      rust.replace('; 3', '; 2'),
      rust.replace('"\\u{0}"', 'read()'),
      `${rust}fn other() {}\n`,
    ]) {
      assert.equal(reverse(invalid), undefined);
    }
  });

  it('reconstructs the nested arithmetic grammar with multiplication binding first', async () => {
    const source = read('experiments/issue-57-session/arithmetic.lino');
    assert.equal(renderGrammarLinks(parseGrammarLinks(source)), source);
    if (process.env.VERIFY_GRAMMAR_SOURCES) {
      assert.equal(await upstreamArithmetic(), source);
    }
    const parser = arithmeticParser();
    const tree = parser.parse('2+3*4');
    assert.equal(tree.children[1].kind, 'arithmetic.additive');
    assert.equal(
      tree.children[2].children[1].kind,
      'arithmetic.multiplicative'
    );
    assert.equal(parser.parseTree('(x+y)*3').ok, true);
    assert.equal(parser.parseTree('x+*y').ok, false);
    assert.throws(
      () => convertArithmetic('x\n  category variable\n'),
      /start rule/u
    );
    assert.throws(
      () => convertArithmetic('x\n  unknown variable\n'),
      /relation/u
    );
  });

  it('checks project arithmetic exports against the upstream grammar and executes their round trips', async () => {
    for (const { name, fragment, rust, original } of arithmeticExports(
      translator
    )) {
      const returned = translator.translateFragment(rust, 'rust', 'javascript');
      const expected = translator.toMeta(fragment, 'javascript').functions;
      assert.equal(expected[0].body.statements[0].value.operator, name);
      assert.deepEqual(translator.toMeta(rust, 'rust').functions, expected);
      assert.deepEqual(
        translator.toMeta(returned, 'javascript').functions,
        expected
      );
      if (!translationOnly) {
        const actual = await load(`export ${returned}`);
        for (const [a, b] of inputs) {
          assert.equal(actual[name](a, b), original(a, b));
        }
      }
    }
  });
});

function moduleOperations(meta) {
  const links = parseLinks(meta);
  checkDefinitions(links);
  return links[0].values.map((operation) => operation.values[0].id);
}

describe('text functions through the meta language', () => {
  it('preserves ordered delimiter transitions, nesting and source positions', async () => {
    const js = read('js/src/translation/comment-syntax.js');
    const rust = read('rust/src/formal/comment_syntax.rs');
    const translated = translateTextModule(js, 'javascript');
    const recovered = translateTextModule(rust, 'rust');
    assert.equal(translated.output, rust);
    assert.equal(recovered.output, js);
    assert.equal(forward(recovered.output), rust);
    assert.equal(reverse(translated.output), js);
    assert.match(
      translated.meta,
      /^ {4}steps toggle-quote skip-quoted enter-delimiter leave-delimiter$/mu
    );
    if (translationOnly) {
      return;
    }
    const other = await load(recovered.output);
    for (const [
      prefix,
      input,
      open,
      close,
      nested,
      strings,
      consumed,
      closed,
    ] of scanInputs) {
      const source = prefix + input;
      const span = prefix + consumed;
      for (const scan of [blockCommentEnd, other.blockCommentEnd]) {
        assert.deepEqual(
          scan(source, prefix.length, [open, close], nested, strings),
          { end: span.length, closed }
        );
        assert.deepEqual(
          scan(
            [...source],
            [...prefix].length,
            [[...open], [...close]],
            nested,
            strings
          ),
          { end: [...span].length, closed }
        );
      }
    }
  });

  it('translates new names, quote characters and different priority between steps', async () => {
    const rust = read('rust/src/formal/comment_syntax.rs');
    const alternate = rust
      .replace('block_comment_end', 'scan_region')
      .replaceAll('chars', 'input_data')
      .replaceAll('comment_strings', 'quotes')
      .replace(`== '"'`, `== 'π'`)
      .replace(
        /(nested && matches[^}]+)(\} else if )(matches\(end, close\)[^}]+)/u,
        '$3$2$1'
      );
    const { output, meta } = translateTextModule(alternate, 'rust');
    assert.match(meta, /skip-quoted leave-delimiter enter-delimiter/u);
    assert.equal(forward(output), alternate);
    if (!translationOnly) {
      const { scanRegion } = await load(output);
      assert.deepEqual(scanRegion('|π|π|.', 0, ['|', '|'], true, true), {
        end: 5,
        closed: true,
      });
    }
    assert.equal(reverse(rust.replace('depth -= 1', 'depth += 1')), undefined);
    assert.throws(
      () => reverse(rust.replace('end += open.len()', 'end += close.len()')),
      /binding/u
    );
    assert.throws(() => reverse(rust.replaceAll('chars', 'mark')), /binding/u);
    const skip = ' else if quoted {\n            end += 1;\n        }';
    for (const replacement of ['', skip + skip]) {
      assert.throws(
        () => reverse(rust.replace(skip, replacement)),
        /transition/u
      );
    }
    assert.throws(
      () => reverse(rust.replace(`== '"'`, `== '🍃'`)),
      /delimiter/u
    );
  });
});

describe('text modules through the meta language', () => {
  it('translates a complete module with multiple operations and Unicode comments', async () => {
    const source = `// Код разделителя
export function startsHere(value) {
  return value.startsWith('π');
}

export function endsHere(value) {
  return value.endsWith('π');
}

export function present(value) {
  return value.includes('π');
}

export function empty(value) {
  return value.length === 0;
}
`;
    const { output, meta } = translateTextModule(source, 'javascript');
    assert.deepEqual(moduleOperations(meta), [
      'starts-with',
      'ends-with',
      'contains',
      'is-empty',
    ]);
    assert.match(output, /value\.contains\('π'\)/u);
    const returned = translateTextModule(output, 'rust');
    assert.equal(returned.meta, meta);
    assert.equal(returned.output, source);
    if (translationOnly) {
      return;
    }
    const functions = await load(returned.output);
    assert.equal(functions.startsHere('πx'), true);
    assert.equal(functions.endsHere('πx'), false);
    assert.equal(functions.present('🌏π'), true);
    assert.equal(functions.empty(''), true);
  });

  it('maps new bindings and distinguishes missing from empty fields', async () => {
    const source = read('rust/src/meta/language_id.rs')
      .replace('split_version', 'parse_pair')
      .replaceAll('identifier', 'input_text')
      .replaceAll('version', 'right_side')
      .replaceAll('id,', 'left,')
      .replaceAll("'@'", "'π'");
    const { output, meta } = translateTextModule(source, 'rust');
    assert.match(meta, /^ {4}name parse-pair$/mu);
    assert.equal(forward(output), source);
    if (translationOnly) {
      return;
    }
    const { parsePair } = await load(output);
    assert.deepEqual(parsePair('aπ'), { left: 'a', rightSide: '' });
    assert.deepEqual(parsePair('🌐πbπc'), { left: '🌐', rightSide: 'bπc' });
    assert.deepEqual(parsePair('x'), { left: 'x', rightSide: undefined });
  });

  it('keeps unsupported or inconsistent modules out of the round trip', () => {
    const source = read('js/src/meta/language-id.js');
    for (const invalid of [
      source.replace('at + 1', 'at + 2'),
      source.replace('id: identifier', 'id: other'),
      source.replaceAll('version:', 'id:'),
      source.replaceAll('identifier', 'undefined'),
      source.replace("'@'", "'🌐'"),
      source.replace('version: undefined', 'version: null'),
      source.replace('id: identifier', 'newName: identifier'),
      `${source}log();\n`,
      `${source}\n${source}`,
    ]) {
      let result;
      try {
        result = translateTextModule(invalid, 'javascript');
      } catch (error) {
        assert.match(error.message, /binding|delimiter/u);
      }
      assert.equal(result, undefined);
    }
  });
});

describe('record suffix searches through the meta language', () => {
  it('preserves the nearest eligible record and the length of its nonempty suffix', async () => {
    const source = read('js/src/formal/machine-reader-wasm-control.js');
    const rust = forward(source);
    assert.equal(reverse(rust), source);
    if (!translationOnly) {
      const { wasmLoopAcrossIfs } = await load(reverse(rust));
      const outer = { top: 'outer' };
      const inner = { top: 'inner' };
      const branch = { otherwise: 'alternate' };
      const frames = [outer, branch, inner, branch, branch];
      const found = wasmLoopAcrossIfs(frames);
      assert.equal(found.loop, inner);
      assert.equal(found.depth, 2);
      for (const input of [[], [branch], [inner], [outer, {}, branch]]) {
        assert.equal(wasmLoopAcrossIfs(input), undefined);
      }
    }
    assert.throws(
      () => reverse(rust.replace('!otherwise(item)', '!top(item)')),
      /binding/u
    );
    assert.throws(
      () => reverse(rust.replaceAll('depth', 'selected_loop')),
      /binding/u
    );
    assert.throws(
      () => reverse(rust.replaceAll('selected_loop', 'selected_class')),
      SyntaxError
    );
    assert.equal(reverse(rust.replace('> 0', '>= 0')), undefined);
    assert.equal(
      forward(source.replace('findLastIndex', 'findIndex')),
      undefined
    );
    assert.equal(
      forward(source.replace('length - 1', 'length - 2')),
      undefined
    );
  });

  it('reads independently named record projections from Rust', async () => {
    const rust = `pub fn find_group<T>(
    records: &[T],
    nested: impl Fn(&T) -> bool,
    visible: impl Fn(&T) -> bool,
) -> Option<(&T, usize)> {
    let pos = records.iter().rposition(|item| !nested(item))?;
    let selected_parent = &records[pos];
    let child_count = records.len() - 1 - pos;
    (visible(selected_parent) && child_count > 0).then_some((selected_parent, child_count))
}
`;
    const js = reverse(rust);
    assert.equal(forward(js), rust);
    if (translationOnly) {
      return;
    }
    const { findGroup } = await load(js);
    const parent = { visible: true };
    assert.deepEqual(findGroup([parent, { nested: true }]), {
      parent,
      childCount: 1,
    });
    assert.equal(findGroup([{}, { nested: true }]), undefined);
  });
});
