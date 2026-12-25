import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';

const contractPath = new URL(
  '../../examples/rosetta/832.json',
  import.meta.url
);
const contract = JSON.parse(await readFile(contractPath, 'utf8'));
const samples = ['møøse', '𝔘𝔫𝔦𝔠𝔬𝔡𝔢', 'J̲o̲s̲é̲', ''];
const quotePairs = ['“”', '«»', '„“', '„”', '‘’', '「」'];

// Reuse the profile's spelling and punctuation for a single print statement.
// The eight statements are authored here, independently of formal translation.
async function sourceFor(profile) {
  const example = await readFile(
    new URL(
      `../../examples/programs/natural/string-length/string-length.${profile}.txt`,
      import.meta.url
    ),
    'utf8'
  );
  const line = example
    .split('\n')
    .find(
      (line) =>
        /scalar-length/i.test(line) &&
        quotePairs.some((pair) => line.includes(`(${pair})`))
    );
  const pair = quotePairs.find((pair) => line?.includes(`(${pair})`));
  if (!pair) {
    throw new Error(`Missing empty text length statement in ${profile}`);
  }
  const [opening, closing] = pair;
  const bytesLine = line.replace(/scalar-length/i, (name) =>
    name.startsWith('S') ? 'Utf8-length' : 'utf8-length'
  );
  const lines = samples.flatMap((sample) => {
    const literal = `(${opening}${sample}${closing})`;
    return [
      line.replace(`(${pair})`, literal),
      bytesLine.replace(`(${pair})`, literal),
    ];
  });
  return `${lines.join('\n')}\n`;
}

const profiles = controlledProfiles;
for (const profile of profiles) {
  contract.sources[profile] = await sourceFor(profile);
}
await writeFile(contractPath, `${JSON.stringify(contract, null, 2)}\n`);
console.log(
  `Wrote String length fixtures for ${profiles.length} controlled profiles`
);
