// Check concrete records independently of the semantic round-trip comparison.
import assert from 'node:assert/strict';
import {
  createTranslator,
  languages,
  machineTargetIds,
  naturalLanguageIds,
  queryLanguageIds,
  reconstructConcrete,
  materializeMeta,
} from '../../js/src/index.js';
import { versionsOf } from '../../js/src/formal/versions.js';

const translator = createTranslator();
const query = new Set(queryLanguageIds);
const groups = {
  formal: Object.keys(languages).filter((id) => !query.has(id)),
  editions: Object.keys(languages).flatMap((id) =>
    versionsOf(id).map(({ version }) => `${id}@${version}`)
  ),
  natural: naturalLanguageIds(),
  query: [...query],
  machine: machineTargetIds,
};
const marker = 'π 😀';
const secondMarker = '漢字 β';
const statementMarker = 'ثالث 🎲';
const sample = `// ${marker}\nconst value = 5;\nconsole.log(value + 2);\n`;
function declarationSample(id, separate = false) {
  const source = `// ${marker}${separate ? '\n' : ''}
// ${secondMarker}
function plus(a) {
  const value = 5;
  return a + value;
}
${separate ? `// ${statementMarker}\n` : ''}console.log(plus(2));
`;
  return translator
    .translate(source, 'javascript', id)
    .replaceAll(/\r?\n/gu, '\r\n');
}

function nestedSample(id) {
  const written = translator.translate(
    `function plus(a) {
  // ${marker}
  const value = 5;
  // ${secondMarker}
  return a + value;
}
console.log(plus(2));
`,
    'javascript',
    id
  );
  return written.replaceAll(/\r?\n/gu, '\r\n');
}

function repeatedSample(id) {
  const source = `// ${marker}
// ${marker}

// ${marker}
// ${marker}
function plus(a) {
  // ${marker}
  const value = 5;
  // ${marker}
  return a + value;
}
// ${marker}
// ${marker}
function also(a) {
  // ${marker}
  const value = 6;
  // ${marker}
  return a + value;
}
console.log(also(plus(2)));`;
  return translator
    .translate(source, 'javascript', id)
    .replaceAll(/\r?\n/gu, '\r\n');
}

function samples(group, id) {
  const written =
    group === 'query'
      ? `-- ${marker}\nSELECT age FROM people;\n`
      : translator.translate(sample, 'javascript', id);
  const body = written.trimEnd().replaceAll(/\r?\n/gu, '\n');
  const paired =
    group === 'query'
      ? `-- ${marker}\nSELECT age FROM people;\n-- ${secondMarker}`
      : translator.translate(
          sample.replace('console.log', `// ${secondMarker}\nconsole.log`),
          'javascript',
          id
        );
  const adjacent = body.replace(/^.*π 😀.*$/mu, (line) =>
    [line, '\t ', line.replace(marker, secondMarker)].join('\r\n')
  );
  return {
    ...(group === 'query'
      ? {}
      : {
          declaration: declarationSample(id),
          ownership: declarationSample(id, true),
          nested: nestedSample(id),
          repeated: repeatedSample(id),
        }),
    adjacent,
    paired: paired.trimEnd().replaceAll('\r\n', '\n').replace('\n', '\r\n'),
    lf: `${body}\n`,
    eof: body,
    crlf: `${body.replaceAll('\n', '\r\n')}\r\n\t \r\n`,
  };
}

function checkOwnership(meta, sequence, comments) {
  const fn = meta.functions[0];
  assert.deepEqual(meta.comments, [marker]);
  assert.deepEqual(fn.comments, [secondMarker]);
  const notes = meta.main.statements.filter((s) => s.kind === 'Comment');
  assert.deepEqual(
    notes.map((s) => s.text),
    [statementMarker]
  );
  const header = (owner) =>
    owner.layout.references.find(
      (ref) => ref.field === 'comments' && ref.index === 0
    );
  const ranges = [header(meta), header(fn), notes[0].layout];
  for (const [i, token] of comments.entries()) {
    assert.equal(ranges[i].start, token.start);
    assert.equal(ranges[i].end, token.end);
  }
  // Fortran puts the main program before its contained functions.
  const owners = ['comments', 'functions', 'main.statements'];
  const expected = comments
    .map((token, i) => ({ token, field: owners[i] }))
    .sort((a, b) => a.token.start - b.token.start)
    .map(({ field }) => field);
  const actual = sequence.items.filter(
    ({ field, value }) =>
      owners.includes(field) &&
      (field !== 'main.statements' || value.kind === 'Comment')
  );
  assert.deepEqual(
    actual.map(({ field }) => field),
    expected
  );
  const statement = actual.find(({ field }) => field === 'main.statements');
  assert.equal(statement.start, comments[2].start);
  assert.equal(statement.end, comments[2].end);
}

function markersFor(layout) {
  if (layout === 'ownership') {
    return [marker, secondMarker, statementMarker];
  }
  return ['declaration', 'nested', 'paired', 'adjacent'].includes(layout)
    ? [marker, secondMarker]
    : [marker];
}

function markedComments(syntax, bytes, markers, layout) {
  const count = layout === 'repeated' ? 10 : 1;
  return markers.flatMap((label) => {
    const matches = syntax.children.filter(
      (c) => c.type === 'comment' && c.text.includes(label)
    );
    assert.equal(matches.length, count, 'unexpected marked token count');
    let offset = 0;
    for (const comment of matches) {
      assert.ok(!comment.text.endsWith('\r'), 'line ending inside comment');
      const found = bytes.indexOf(label, offset);
      assert.equal(
        comment.start +
          Buffer.byteLength(comment.text.slice(0, comment.text.indexOf(label))),
        found
      );
      offset = found + Buffer.byteLength(label);
    }
    assert.equal(bytes.indexOf(label, offset), -1, 'extra marker');
    return matches;
  });
}

function checkRepeated(meta, sequence, comments, id) {
  const ranges = [];
  const header = (owner) => {
    assert.deepEqual(owner.comments, [marker, marker]);
    for (const index of [0, 1]) {
      ranges.push(
        owner.layout.references.find(
          (ref) => ref.field === 'comments' && ref.index === index
        )
      );
    }
  };
  header(meta);
  assert.equal(meta.functions.length, 2);
  for (const fn of meta.functions) {
    header(fn);
    for (const index of [0, 2]) {
      const note = fn.body.statements[index];
      assert.equal(note.kind, 'Comment');
      assert.equal(note.text, marker);
      ranges.push(note.layout);
    }
  }
  const span = ({ start, end }) => [start, end];
  assert.deepEqual(ranges.map(span), comments.map(span));
  const saved = JSON.parse(JSON.stringify(sequence));
  const file = saved.items.filter((item) => item.field === 'comments');
  assert.deepEqual(file.map(span), comments.slice(0, 2).map(span));

  // Edit the fifth copy in the saved sequence and locate it after re-reading.
  const first = saved.items.find(
    (item) => item.field === 'functions' && item.index === 0
  );
  first.value.body.statements[0].text = secondMarker;
  const output = translator.fromMeta(saved, id, { from: id });
  const reread = translator.toMeta(output, id);
  assert.equal(reread.functions[0].body.statements[0].text, secondMarker);
  const copies = output
    .split(secondMarker)
    .map((part) => part.split(marker).length - 1);
  assert.deepEqual(copies, [4, 5]);
}

function check(id, source, layout) {
  const meta = translator.toMeta(source, id);
  const { syntax } = materializeMeta(meta).layout;
  assert.equal(syntax.language, id);
  assert.equal(syntax.unit, 'utf8');
  assert.deepEqual(syntax.errors, []);
  assert.equal(reconstructConcrete(syntax), source);
  const sequence = materializeMeta(meta, { representation: 'sequence' });
  assert.equal(reconstructConcrete(sequence.layout.syntax), source);
  const bytes = Buffer.from(source);
  let position = 0;
  for (const child of syntax.children) {
    assert.equal(child.start, position);
    assert.equal(child.end, child.start + Buffer.byteLength(child.text));
    assert.deepEqual(
      bytes.subarray(child.start, child.end),
      Buffer.from(child.text)
    );
    position = child.end;
  }
  assert.equal(position, bytes.length);
  assert.equal(syntax.end, position);
  const markers = markersFor(layout);
  const comments = markedComments(syntax, bytes, markers, layout);
  if (layout === 'repeated') {
    checkRepeated(meta, sequence, comments, id);
  }
  if (comments.length === 2) {
    assert.ok(comments[0].end < comments[1].start, 'expected separate tokens');
  }
  if (layout === 'ownership') {
    checkOwnership(meta, sequence, comments);
  }
  if (layout === 'declaration') {
    const fn = meta.functions[0];
    assert.deepEqual(fn.comments, markers);
    for (const [index, token] of comments.entries()) {
      const reference = fn.layout.references.find(
        (ref) => ref.field === 'comments' && ref.index === index
      );
      assert.equal(reference.start, token.start);
      assert.equal(reference.end, token.end);
    }
  }
  if (layout === 'nested') {
    const block = meta.functions[0].body;
    const { statements } = block;
    assert.equal(statements[1].kind, 'Declaration');
    for (const [i, token] of comments.entries()) {
      const index = i * 2;
      const statement = statements[index];
      assert.equal(statement.kind, 'Comment');
      const reference = block.layout.references.find(
        (ref) => ref.field === 'statements' && ref.index === index
      );
      for (const range of [statement.layout, reference]) {
        assert.equal(range.start, token.start);
        assert.equal(range.end, token.end);
      }
    }
  }
  const rules = new Set();
  const concepts = new Set();
  const commentRules = new Set();
  for (const p of syntax.productions) {
    assert.ok(p.start >= 0 && p.start <= p.end && p.end <= position);
    rules.add(p.rule);
    concepts.add(p.concept);
  }
  for (const comment of comments) {
    const covering = syntax.productions.filter(
      (p) =>
        p.concept === 'Comment' &&
        p.start <= comment.start &&
        comment.end <= p.end &&
        comments.every(
          (other) =>
            other === comment || other.end <= p.start || p.end <= other.start
        )
    );
    assert.ok(covering.length, 'missing separate comment production');
    for (const p of covering) {
      commentRules.add(p.rule);
    }
  }
  assert.ok(concepts.size > 1, 'missing program productions');
  return {
    commentRules: [...commentRules],
    rules: [...rules],
    concepts: [...concepts],
  };
}
for (const [group, ids] of Object.entries(groups)) {
  for (const id of ids) {
    for (const [layout, source] of Object.entries(samples(group, id))) {
      try {
        console.log(
          JSON.stringify({ group, id, layout, ...check(id, source, layout) })
        );
      } catch (e) {
        console.log(
          JSON.stringify({ group, id, layout, error: e.message.slice(0, 100) })
        );
        process.exitCode = 1;
      }
    }
  }
}
