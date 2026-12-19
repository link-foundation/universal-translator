import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const fixtures = [
  ['bash', 'sh'],
  ['perl', 'pl'],
  ['matlab', 'm'],
].map(([language, extension]) => {
  const file = new URL(
    `../../examples/rosetta/loops-continue/list.${extension}`,
    import.meta.url
  );
  return [
    language,
    'Rosetta task',
    readFileSync(file, 'utf8'),
    '1, 2, 3, 4, 5\n6, 7, 8, 9, 10\n',
  ];
});

const bash = `continue() { echo 7; }
for ((i = 1; i <= 2; i++)); do
  for ((j = 1; j <= 4; j++)); do
    continue
    if [ $((j + 0)) -le 1 ]; then
      builtin continue 1
    fi
    if ((j == 3)); then
      break
    fi
    echo "$j"
  done
  echo "$i"
done
`;

const perl = `for my $i (1 .. 2) {
    for my $j (1 .. 4) {
        if ($j == 1) { next; }
        if ($j == 3) { last; }
        print "$j\\n";
    }
    print "$i\\n";
}
`;

const matlab = `for i = 1:2
    for j = 1:4
        if j == 1
            continue;
        end
        if j == 3
            break;
        end
        fprintf('%d\\n', j);
    end
    fprintf('%d\\n', i);
end
`;

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const examples = [
  ...fixtures,
  [
    'bash',
    'shadowed command and nearest loop',
    bash,
    '7\n7\n2\n7\n1\n7\n7\n2\n7\n2\n',
  ],
  ['perl', 'nearest loop', perl, '2\n1\n2\n2\n'],
  ['matlab', 'nearest loop', matlab, '2\n1\n2\n2\n'],
];

let failures = 0;
for (const [language, name, source, expected] of examples) {
  assert.equal(observeProgram(source, language, {}).stdout, expected);
  for (const engine of engines) {
    try {
      const translated = engine.translate(source, language, 'javascript');
      assert.equal(
        observeProgram(translated, 'javascript', {}).stdout,
        expected
      );
      engine.assertMeaning(source, translated, language, 'javascript');
      const restored = engine.translate(translated, 'javascript', language);
      assert.equal(observeProgram(restored, language, {}).stdout, expected);
      engine.assertMeaning(translated, restored, 'javascript', language);
      console.log(`PASS ${engine.name} ${language} ${name}`);
    } catch (error) {
      console.error(
        `FAIL ${engine.name} ${language} ${name}: ${error.message}`
      );
      failures += 1;
    }
  }
}

for (const engine of engines) {
  const translateBash = (source) =>
    engine.translate(source, 'bash', 'javascript');
  assert.throws(
    () => translateBash(bash.replace('continue 1', 'continue 2')),
    /Bash loop transfers require the nearest loop/
  );
  assert.throws(
    () => translateBash(bash.replace('-le', '- le')),
    /Unsupported Bash test operator/
  );
}
process.exitCode = failures ? 1 : 0;
