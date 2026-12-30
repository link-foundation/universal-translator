import { expect, it } from 'test-anywhere';
import {
  createTranslator,
  formatMeta,
  machineTargetIds,
  versionsOf,
  materializeMeta,
  reconstructConcrete,
} from '../src/index.js';

const t = createTranslator();
const source =
  '// π\r\nconst x = 1;\r\nfunction plus(a) { return a + 1; }\r\nconsole.log(plus(x));\r\n';

it('retains the CST with nested byte ranges outside semantic traversal', () => {
  const meta = t.toMeta(source, 'javascript');
  expect(reconstructConcrete(meta.layout.syntax)).toBe(source);
  expect(meta.layout.end).toBe(
    new globalThis.TextEncoder().encode(source).length
  );
  expect(Object.keys(meta).includes('layout')).toBe(false);
  const fn = meta.functions[0];
  const ret = fn.body.statements[0];
  for (const item of [fn, fn.body, ret, ret.value]) {
    expect(item.layout.references.length > 0).toBe(true);
  }
  const { start, end } = ret.value.layout;
  expect(
    new globalThis.TextDecoder().decode(
      new globalThis.TextEncoder().encode(source).slice(start, end)
    )
  ).toBe('a + 1');
  expect(formatMeta(meta, { layout: true })).toContain('concrete-syntax');
  expect(formatMeta(meta)).not.toContain('concrete-syntax');
});
it('serializes grouped or ordered nodes and reads either back for translation', () => {
  const meta = t.toMeta(source, 'javascript');
  for (const representation of ['dictionary', 'sequence']) {
    const data = JSON.parse(
      JSON.stringify(t.toMeta(source, 'javascript', { representation }))
    );
    expect(reconstructConcrete(data.layout.syntax)).toBe(source);
    if (representation === 'sequence') {
      expect(data.items.map((item) => item.value.kind)).toEqual([
        'Comment',
        'Declaration',
        'Function',
        'Print',
      ]);
      expect(data.functions).toBeUndefined();
    } else {
      expect(data.functions[0].layout.references[0].field).toBe('body');
    }
    expect(t.fromMeta(data, 'python')).toBe(t.fromMeta(meta, 'python'));
    const ast = materializeMeta(meta, { syntax: 'ast', representation });
    expect(JSON.stringify(ast)).not.toContain('"layout"');
    expect(t.fromMeta(ast, 'python')).toBe(t.fromMeta(meta, 'python'));
  }
});
it('retains only original source for fragments and line-oriented readings', () => {
  for (const [text, from] of [
    ['  return n + 1;\n', 'c'],
    ['Which CPU your machine has?', 'english'],
    ['# comment\nprint(1)\n', 'python'],
  ]) {
    const { program } = t.parseFragment(text, from);
    expect(reconstructConcrete(program.layout.syntax)).toBe(text);
  }
});

it('interleaves Rust imports between a script binding and a function', () => {
  const mixed =
    'let mut map = HashMap::new();\nmod helper;\nuse crate::helper::greet;\nfn main () { let mut map=HashMap::new(); map.insert("key","value"); }';
  const seq = t.toMeta(mixed, 'rust', { representation: 'sequence' });
  expect(seq.items.map((item) => item.field).slice(0, 4)).toEqual([
    'main.statements',
    'imports',
    'imports',
    'functions',
  ]);
  expect(t.fromMeta(seq, 'javascript', { from: 'rust' })).toContain(
    'map.set("key", "value")'
  );
});

it('retains edition names and comment spans on line and token readers', () => {
  const ids = [
    'english',
    'russian',
    'sql',
    'pascal',
    ...versionsOf('javascript').map(({ version }) => `javascript@${version}`),
    ...machineTargetIds,
  ];
  for (const id of ids) {
    const written =
      id === 'sql'
        ? '-- π 😀\nSELECT age FROM people;'
        : t.translate(
            '// π 😀\nconst value = 5;\nconsole.log(value + 2);\n',
            'javascript',
            id
          );
    const input = `${written.trimEnd().replaceAll(/\r?\n/gu, '\r\n')}\r\n\t \r\n`;
    const { syntax } = t.toMeta(input, id).layout;
    expect(syntax.language).toBe(id);
    expect(reconstructConcrete(syntax)).toBe(input);
    const comments = syntax.children.filter(
      (c) => c.type === 'comment' && c.text.includes('π 😀')
    );
    expect(comments.length).toBe(1);
    const [comment] = comments;
    expect(
      syntax.productions.some(
        (p) =>
          p.concept === 'Comment' &&
          p.start <= comment.start &&
          p.end >= comment.end
      )
    ).toBe(true);
  }
});

it('separates comment ranges across a statement and mixed line endings', () => {
  for (const [id, input] of [
    ['javascript', '// π 😀\r\nconst value = 5;\n// 漢字 β'],
    ['english', 'Note: π 😀\r\nCreate value_ with value 5.\nNote: 漢字 β'],
    ['sql', '-- π 😀\r\nSELECT age FROM people;\n-- 漢字 β'],
  ]) {
    const { syntax } = t.toMeta(input, id).layout;
    expect(reconstructConcrete(syntax)).toBe(input);
    const comments = syntax.children.filter((c) => c.type === 'comment');
    expect(comments.length).toBe(2);
    const productions = syntax.productions.filter(
      (p) => p.concept === 'Comment'
    );
    for (const [i, label] of ['π 😀', '漢字 β'].entries()) {
      const token = comments[i];
      const other = comments[1 - i];
      expect(token.text).toContain(label);
      expect(
        productions.some(
          (p) =>
            p.start <= token.start &&
            p.end >= token.end &&
            (p.end <= other.start || p.start >= other.end)
        )
      ).toBe(true);
    }
  }
});

it('keeps separate comment tokens for program notes and statement notes', () => {
  const notes =
    'Note: π 😀\r\n\t \nNote: 漢字 β\r\n\nCreate value_ with value 5.';
  const program = t.toMeta(notes, 'english');
  const comments = program.layout.syntax.children.filter(
    (child) => child.type === 'comment'
  );
  expect(comments.map(({ text, start, end }) => [text, start, end])).toEqual([
    ['Note: π 😀', 0, 13],
    ['Note: 漢字 β', 18, 33],
  ]);
});

it('retains whitespace between adjacent machine instructions and comments', () => {
  for (const id of machineTargetIds) {
    const written = t.translate(source, 'javascript', id);
    const spaced = written.replaceAll('\n', '\r\n\t \n');
    const meta = t.toMeta(spaced, id);
    expect(reconstructConcrete(meta.layout.syntax)).toBe(spaced);
    expect(formatMeta(meta)).toBe(formatMeta(t.toMeta(written, id)));
  }
});

it('links nested comments to their exact byte ranges on line readers', () => {
  const fn =
    'function plus(a) {\n  // π 😀\n  const value = 5;\n  // 漢字 β\n  return a + value;\n}\nconsole.log(plus(2));\n';
  for (const id of ['english', ...machineTargetIds]) {
    const input = t
      .translate(fn, 'javascript', id)
      .replaceAll(/\r?\n/gu, '\r\n');
    const program = t.toMeta(input, id);
    const block = program.functions[0].body;
    const { syntax } = program.layout;
    expect(reconstructConcrete(syntax)).toBe(input);
    for (const [i, label] of ['π 😀', '漢字 β'].entries()) {
      const token = syntax.children.find(
        (child) => child.type === 'comment' && child.text.includes(label)
      );
      const index = 2 * i;
      const statement = block.statements[index];
      expect(statement.kind).toBe('Comment');
      const ref = block.layout.references.find(
        (item) => item.field === 'statements' && item.index === index
      );
      for (const { start, end } of [statement.layout, ref]) {
        expect([start, end]).toEqual([token.start, token.end]);
      }
    }
  }
});

it('keeps the Python 2 encoding header out of declaration comments', () => {
  const header = '# -*- coding: utf-8 -*-';
  const body = '# π 😀\ndef inc(a):\n    return a + 1\n';
  for (const prefix of ['', '#!/usr/bin/python\n']) {
    const input = `${prefix}${header}\n${body}`.replaceAll('\n', '\r\n');
    const meta = t.toMeta(input, 'python@2');
    expect(reconstructConcrete(meta.layout.syntax)).toBe(input);
    const fn = meta.functions[0];
    expect(fn.comments).toEqual(
      prefix ? ['!/usr/bin/python', 'π 😀'] : ['π 😀']
    );
    const ref = fn.layout.references.find(
      (item) =>
        item.field === 'comments' && item.index === fn.comments.length - 1
    );
    expect(ref.start).toBe(input.indexOf('# π'));
    expect(t.fromMeta(meta, 'python@2').split(header).length).toBe(2);
    expect(t.fromMeta(meta, 'javascript')).not.toContain('coding: utf-8');
  }
  for (const [prefix, id] of [
    ['', 'python@3'],
    ['# note\n', 'python@2'],
  ]) {
    const meta = t.toMeta(`${prefix}${header}\n${body}`, id);
    expect(meta.functions[0].comments).toContain(header.slice(2));
  }
});

it('orders file, function and statement comments with their owners', () => {
  const text = `// π 😀

function first(a) {
  return a + 1;
}
// 漢字 β
function plus(a) {
  const value = 5;
  return a + value;
}
// ثالث 🎲
console.log(plus(first(2)));`;
  for (const id of ['javascript', 'fortran', 'agda', ...machineTargetIds]) {
    const input = t
      .translate(text, 'javascript', id)
      .replaceAll(/\r?\n/gu, '\r\n');
    const program = t.toMeta(input, id);
    expect(program.comments).toEqual(['π 😀']);
    expect(program.functions.map((fn) => fn.comments)).toEqual([
      [],
      ['漢字 β'],
    ]);
    expect(program.main.statements[0].text).toBe('ثالث 🎲');
    const sequence = materializeMeta(program, { representation: 'sequence' });
    expect(reconstructConcrete(sequence.layout.syntax)).toBe(input);
    const functions = ['functions[0]', 'functions[1]'];
    const statements = ['main.statements[0]', 'main.statements[1]'];
    const order =
      id === 'fortran' ? [statements, functions] : [functions, statements];
    expect(
      sequence.items.map(({ field, index }) => `${field}[${index}]`)
    ).toEqual(['comments[0]', ...order.flat()]);
  }
});

it('edits one repeated comment by byte range in the sequence', () => {
  const input = `// π 😀
// π 😀

// π 😀
// π 😀
function plus(a) {
  // π 😀
  const value = 5;
  // π 😀
  return a + value;
}
console.log(plus(2));`;
  for (const id of ['javascript', 'english', 'agda', ...machineTargetIds]) {
    const written = t
      .translate(input, 'javascript', id)
      .replaceAll(/\r?\n/gu, '\r\n');
    const sequence = t.toMeta(written, id, { representation: 'sequence' });
    const tokens = sequence.layout.syntax.children.filter(
      (c) => c.type === 'comment' && c.text.includes('π 😀')
    );
    expect(tokens.length).toBe(6);
    const fn = sequence.items.find((item) => item.field === 'functions').value;
    const target = fn.body.statements.find(
      (item) => item.kind === 'Comment' && item.layout.start === tokens[4].start
    );
    target.text = '漢字 β';
    const output = t.fromMeta(sequence, id, { from: id });
    expect(output.split('π 😀').length - 1).toBe(5);
    const reread = t.toMeta(output, id);
    expect(reread.functions[0].body.statements[0].text).toBe('漢字 β');
    expect(reconstructConcrete(sequence.layout.syntax)).toBe(written);
  }
});
