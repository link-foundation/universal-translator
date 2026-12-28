import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { greetings, runGreeting } from '../../examples/rosetta/hello-world.mjs';
import { helloLesson } from '../../examples/rosetta/lesson.mjs';
import lesson from '../../examples/rosetta/8030.json' with { type: 'json' };
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import {
  checkedTranslation,
  javascriptEngine,
  rosettaTargets,
} from '../../scripts/check-rosetta.mjs';

it('runs the beginner lesson in every profile and both binary formats', () => {
  const all = [...rosettaTargets, 'jvm-class', 'wasm'];
  assert.deepEqual(new Set(greetings.keys()), new Set(all));
  const engine = javascriptEngine();
  const seen = new Set();
  for (const profile of all) {
    const code = checkedTranslation(
      engine,
      greetings.get(profile),
      profile,
      'javascript'
    );
    if (!translationOnly && !seen.has(code)) {
      assert.equal(runGreeting(profile, engine), 'Hello world!\n');
      seen.add(code);
    }
  }
  assert.throws(() => runGreeting('unknown'), /--list/u);
});

it('ties the beginner instructions to the pinned exercise and its output', () => {
  const guide = readFileSync(
    new URL(`../../examples/rosetta/${lesson.guide}`, import.meta.url),
    'utf8'
  );
  const example = helloLesson(lesson, greeting);
  assert.ok(guide.includes(example.runs[0].stdout));
  assert.equal(example.revision, lesson.revision);
  assert.throws(
    () => helloLesson(lesson, { ...greeting, revision: 0 }),
    /Stale/u
  );
});
