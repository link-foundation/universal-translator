import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { delimiter } from 'node:path';
import { jasminSamples } from './jasmin-samples.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';

const [, , links, jar, classes] = process.argv;
const samples = [...jasminSamples()];
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'jasmin',
  language: 'jvm',
  format: 'links',
  source: readFileSync(links, 'utf8'),
});
const result = spawnSync(
  'java',
  [
    '-Xmx64m',
    '-XX:ActiveProcessorCount=1',
    '-cp',
    [jar, classes].join(delimiter),
    'JasminSyntax',
  ],
  {
    input: samples
      .map(({ source }) => Buffer.from(source).toString('base64'))
      .join('\n'),
    encoding: 'utf8',
  }
);
process.stderr.write(result.stderr);
const native = result.stdout.trim().split(/\r?\n/u);
if (result.status !== 0 || native.length !== samples.length) {
  throw new Error('Expected one Jasmin response for each source');
}
for (const [index, { source, ok }] of samples.entries()) {
  const parsed = workspace.parse(source, { sourceId: 'jasmin' });
  const exact = reconstructConcrete(parsed.syntax) === source;
  const accepted = native[index] === 'true';
  console.log(
    JSON.stringify({
      index,
      source,
      ok,
      native: accepted,
      links: parsed.ok,
      exact,
    })
  );
  if (!exact || parsed.ok !== ok || accepted !== ok) {
    process.exitCode = 1;
  }
}
