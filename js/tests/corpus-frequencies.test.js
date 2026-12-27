import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { alignedReadings } from '../../experiments/issue-16-corpus-frequencies.mjs';

function count(pairs) {
  return alignedReadings(pairs.map(([en, ru]) => `eng\trus\t${en}\t${ru}`));
}

it('counts distinct normalized source sentences in each direction and rejects conflicting alignments', async () => {
  const pairs = [
    ['work work', 'работа работа'],
    ['Work, work!', 'работы'],
    ['my work', 'работу'],
    ['they work', 'работать'],
    ['we work', 'поработать'],
    ['conflicting work', 'работа'],
    ['conflicting work', 'работать'],
    ['conflicting work', 'работа'],
    ['ambiguous work', 'работает работа'],
    ['some work', 'обработка'],
    ['thanks', 'спасибо'],
    ['thanks', 'СПАСИБО!'],
    ['thanks again', 'благодарю'],
    ['thank you', 'спасибо вам'],
    ['thank you again', 'благодарю вас'],
    ['thank them', 'ещё спасибо'],
    ['thank you and thanks', 'спасибо всем'],
  ];
  assert.deepEqual(await count(pairs), {
    rows: pairs.length,
    readings: {
      english: [
        { forms: ['work'], counts: { 'concept:job': 2, 'concept:work': 2 } },
      ],
      russian: [
        {
          forms: ['спасибо', 'благодарю'],
          counts: { 'concept:thank-you': 2, 'concept:thanks': 2 },
        },
      ],
    },
  });
});

it('keeps the prior for missing or singleton evidence, incomplete meaning sets and function words', async () => {
  const { readings } = await count([
    ['line', 'строка'],
    ['lines', 'две строки'],
    ['string', 'моя строка'],
    ['eat', 'есть'],
    ['eat', 'есть сейчас'],
    ['have', 'у нас есть'],
    ['have', 'есть время'],
    ['and', 'а я'],
    ['and', 'а мы'],
    ['but', 'а он'],
    ['but', 'а она'],
  ]);
  assert.deepEqual(readings, { english: [], russian: [] });
  await assert.rejects(alignedReadings(['rus\teng\tмир\tworld']));
});
