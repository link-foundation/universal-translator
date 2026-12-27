import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import {
  attachTyped,
  fortranFile,
  typedFile,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const profiles = [
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'd',
  'pascal',
  'vb',
];

it('preserves nonzero array seeds in the typed sequence and birthday recipes', () => {
  const pages = [7959, 7961, 12118, 13483, 14395];
  const contracts = new Map(
    pages.map((page) => [
      page,
      JSON.parse(
        readFileSync(new URL(`../${page}.json`, controlledFile), 'utf8')
      ),
    ])
  );
  const selected = (file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) =>
        pages.some((id) => line.startsWith(`{"pageid":${id},`))
      );
  attachTyped(
    contracts,
    selected(controlledFile),
    selected(typedFile).join('\n'),
    selected(fortranFile).join('\n')
  );
  const engine = javascriptEngine();
  for (const { sources, runs } of contracts.values()) {
    for (const profile of profiles) {
      const js = checkedTranslation(
        engine,
        sources[profile],
        profile,
        'javascript'
      );
      assertBehavior(observeProgram, js, 'javascript', runs);
    }
  }
});

it('initializes the last element with the supplied literal, even after an empty allocation', () => {
  const allocate = (name, length) => [
    0,
    'declare',
    {
      name: ['name', name],
      value: [
        'new-array',
        { length: ['number', length], fill: ['number', '7'] },
      ],
    },
  ];
  const rows = [
    allocate('var0', '0'),
    allocate('var1', '3'),
    [
      0,
      'print-line',
      {
        value: ['element', { array: ['name', 'var1'], index: ['number', '2'] }],
      },
    ],
  ];
  const engine = javascriptEngine();
  for (const profile of profiles) {
    const source = typedSource(rows, profile);
    const js = checkedTranslation(engine, source, profile, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', [{ stdout: '7\n' }]);
  }
});
