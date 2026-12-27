// Regenerate the aggregate code and prose counts from the pinned corpora.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { meaningsOf } from '../js/src/natural/comments.js';
import { vocabularyConcepts } from '../js/src/natural/vocabulary.js';

const rosetta = {
  path: 'docs/case-studies/issue-8/data/rosetta-code/coverage.json',
  sha256: 'ec4115e5d301e246cc09ba47ab77a45a40f236dbd97e893e413c36e809b2ecba',
};
const tatoeba = {
  url: 'https://raw.githubusercontent.com/Helsinki-NLP/Tatoeba-Challenge/bd05f087e91e359a88594bd6d6c99a079e0ac621/data/release/test/v2023-09-26/tatoeba-test-v2023-09-26.eng-rus.txt.gz',
  sha256: 'e7b420bb017e8191c41f4bdaf3725b764dcfcfae580b57c36e11bb5e884f025d',
};

function verified(file, sha256) {
  const bytes = readFileSync(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
  return bytes;
}

const words = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{M}]+/gu) ?? [];

// Pool inflections only when the entire set of possible readings agrees.
function alignmentIndex(concepts, from, to) {
  const { meanings } = meaningsOf(from);
  const grammatical = new Set(['pronoun', 'preposition', 'conjunction']);
  const forms = new Map();
  for (const concept of concepts) {
    for (const form of new Set(concept.forms[from])) {
      if (!/^[\p{L}\p{M}]+$/u.test(form)) {
        continue;
      }
      if (!forms.has(form)) {
        forms.set(form, []);
      }
      forms.get(form).push(concept);
    }
  }
  const groups = new Map();
  const index = new Map();
  for (const [form, candidates] of forms) {
    // Other readings (including semantic primes) would make the sample
    // incomplete. Function words can align to unrelated clauses too easily.
    const available = meanings.get(form);
    if (
      candidates.length < 2 ||
      candidates.length !== available?.length ||
      candidates.some(
        (c) =>
          grammatical.has(c.part) ||
          !c.forms[to]?.length ||
          !available.includes(`concept:${c.id}`)
      )
    ) {
      continue;
    }
    const key = JSON.stringify(candidates.map((c) => c.id));
    if (!groups.has(key)) {
      const glosses = candidates.map(({ id, forms: translations }) => ({
        meaning: `concept:${id}`,
        phrases: translations[to]
          .map((text) => words(text).join(' '))
          .filter(Boolean),
      }));
      groups.set(key, { forms: [], glosses, sentences: new Map() });
    }
    const group = groups.get(key);
    group.forms.push(form);
    index.set(form, group);
  }
  return { index, groups };
}

function observe({ index }, source, target) {
  const groups = new Set(
    source.map((token) => index.get(token)).filter(Boolean)
  );
  if (!groups.size) {
    return;
  }
  const sentence = source.join(' ');
  const aligned = ` ${target.join(' ')} `;
  for (const { glosses, sentences } of groups) {
    for (const { meaning, phrases } of glosses) {
      if (!phrases.some((phrase) => aligned.includes(` ${phrase} `))) {
        continue;
      }
      // A conflict is permanent, even if a later translation votes again.
      const previous = sentences.get(sentence);
      sentences.set(
        sentence,
        previous === undefined || previous === meaning ? meaning : null
      );
    }
  }
}

function measured({ groups }) {
  const readings = [];
  for (const { forms, glosses, sentences } of groups.values()) {
    const counts = Object.fromEntries(
      glosses.map(({ meaning }) => [meaning, 0])
    );
    for (const meaning of sentences.values()) {
      if (meaning) {
        counts[meaning]++;
      }
    }
    if (Object.values(counts).every((n) => n >= 2)) {
      readings.push({ forms, counts });
    }
  }
  return readings;
}

export async function alignedReadings(lines) {
  const concepts = vocabularyConcepts();
  const english = alignmentIndex(concepts, 'english', 'russian');
  const russian = alignmentIndex(concepts, 'russian', 'english');
  let rows = 0;
  for await (const line of lines) {
    const [from, to, en, ru, extra] = line.split('\t');
    assert(from === 'eng' && to === 'rus' && en && ru && extra === undefined);
    const left = words(en);
    const right = words(ru);
    observe(english, left, right);
    observe(russian, right, left);
    rows++;
  }
  return {
    rows,
    readings: { english: measured(english), russian: measured(russian) },
  };
}

async function generate(corpus) {
  assert(corpus, 'Pass the pinned Tatoeba English–Russian .txt.gz file');
  const compressed = verified(corpus, tatoeba.sha256);
  const input = createGunzip();
  const lines = createInterface({ input, crlfDelay: Infinity });
  input.end(compressed);
  const { rows, readings } = await alignedReadings(lines);
  const report = JSON.parse(
    verified(new URL(`../${rosetta.path}`, import.meta.url), rosetta.sha256)
  );
  const languageTasks = {};
  for (const { languages } of report.tasks) {
    for (const language of Object.keys(languages)) {
      languageTasks[language] = (languageTasks[language] ?? 0) + 1;
    }
  }
  assert.deepEqual(
    languageTasks,
    Object.fromEntries(
      Object.entries(report.summary.languages).map(([id, { tasks }]) => [
        id,
        tasks,
      ])
    )
  );

  const frequencies = {
    code: {
      source: { ...rosetta, tasks: report.tasks.length },
      languageTasks: Object.fromEntries(Object.entries(languageTasks).sort()),
    },
    prose: {
      source: { ...tatoeba, rows },
      readings,
    },
  };
  if (process.argv.includes('--check')) {
    const checkedIn = new URL(
      '../data/translation/corpus-frequencies.json',
      import.meta.url
    );
    assert.deepEqual(frequencies, JSON.parse(readFileSync(checkedIn, 'utf8')));
    process.stdout.write(
      `Verified ${report.tasks.length} task counts and ${rows} English–Russian pairs\n`
    );
  } else {
    process.stdout.write(`${JSON.stringify(frequencies, null, 2)}\n`);
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  await generate(process.argv[2]);
}
