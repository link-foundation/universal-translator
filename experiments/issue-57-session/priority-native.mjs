// Check a wider profile on selected reviewed Rosetta examples. Validate the
// tree in both directions and compare both outputs against independent runs.
import { readFileSync } from 'node:fs';
import { javascriptEngine, verifyPair } from '../../scripts/check-rosetta.mjs';

const [profile, ...pages] = process.argv.slice(2);
if (!pages.length || pages.some((page) => !/^[1-9][0-9]*$/u.test(page))) {
  throw new Error('Provide a target profile followed by numeric page IDs');
}
const engine = javascriptEngine();
for (const page of pages) {
  const path = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const fixture = JSON.parse(readFileSync(path, 'utf8'));
  try {
    verifyPair(fixture, profile, engine);
    console.log(`${profile} ${page} matched all ${fixture.runs.length} runs`);
  } catch (error) {
    console.error(`${profile} ${page} failed`, error.message);
    process.exitCode = 1;
  }
}
