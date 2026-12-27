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
const sample = `// ${marker}\nconst value = 5;\nconsole.log(value + 2);\n`;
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
    adjacent,
    paired: paired.trimEnd().replaceAll('\r\n', '\n').replace('\n', '\r\n'),
    lf: `${body}\n`,
    eof: body,
    crlf: `${body.replaceAll('\n', '\r\n')}\r\n\t \r\n`,
  };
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
  const markers =
    layout === 'paired' || layout === 'adjacent'
      ? [marker, secondMarker]
      : [marker];
  const comments = markers.map((label) => {
    const matches = syntax.children.filter(
      (c) => c.type === 'comment' && c.text.includes(label)
    );
    assert.equal(matches.length, 1, 'expected one marked comment token');
    const [comment] = matches;
    assert.ok(!comment.text.endsWith('\r'), 'line ending inside comment');
    assert.equal(
      comment.start +
        Buffer.byteLength(comment.text.slice(0, comment.text.indexOf(label))),
      bytes.indexOf(label)
    );
    return comment;
  });
  if (comments.length === 2) {
    assert.ok(comments[0].end < comments[1].start, 'expected separate tokens');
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
