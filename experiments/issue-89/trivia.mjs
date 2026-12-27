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
const sample = `// ${marker}\nconst value = 5;\nconsole.log(value + 2);\n`;
function samples(group, id) {
  const written =
    group === 'query'
      ? `-- ${marker}\nSELECT age FROM people;\n`
      : translator.translate(sample, 'javascript', id);
  const body = written.trimEnd().replaceAll(/\r?\n/gu, '\n');
  return {
    lf: `${body}\n`,
    eof: body,
    crlf: `${body.replaceAll('\n', '\r\n')}\r\n\t \r\n`,
  };
}

function check(id, source) {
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
  const comments = syntax.children.filter(
    (c) => c.type === 'comment' && c.text.includes(marker)
  );
  assert.equal(comments.length, 1, 'expected one marked comment token');
  const [comment] = comments;
  const rules = new Set();
  const concepts = new Set();
  const commentRules = new Set();
  for (const p of syntax.productions) {
    assert.ok(p.start >= 0 && p.start <= p.end && p.end <= position);
    rules.add(p.rule);
    concepts.add(p.concept);
    if (
      p.concept === 'Comment' &&
      p.start <= comment.start &&
      comment.end <= p.end
    ) {
      commentRules.add(p.rule);
    }
  }
  assert.ok(commentRules.size, 'missing comment production');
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
          JSON.stringify({ group, id, layout, ...check(id, source) })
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
