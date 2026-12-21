#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import samples from '../../data/grammars/kotlin/scanner-samples.json' with { type: 'json' };

// KtPsiFactory checks syntax without resolving symbols or generating bytecode.
const home = process.argv[2];
if (!home) {
  throw new Error('Provide the Kotlin 2.5.0 installation directory');
}
const cases = samples.map(({ feature, source, ok, psiAccepts }) => [
  feature,
  psiAccepts ?? ok,
  source,
]);
const directory = new URL('../../examples/rosetta/', import.meta.url);
for (const name of readdirSync(directory).sort()) {
  if (/^\d+\.json$/u.test(name)) {
    const { sources } = JSON.parse(readFileSync(new URL(name, directory)));
    if (typeof sources?.kotlin === 'string') {
      cases.push([name, true, sources.kotlin]);
    }
  }
}
const input = cases
  .map(([name, ok, code]) =>
    [name, ok, Buffer.from(code).toString('base64')].join('\t')
  )
  .join('\n');
execFileSync(
  'java',
  [
    '-Xmx144m',
    '-Xss1m',
    '-XX:ActiveProcessorCount=1',
    '-cp',
    `${home}/lib/*`,
    fileURLToPath(new URL('./KotlinSyntax.java', import.meta.url)),
  ],
  { input, stdio: ['pipe', 'inherit', 'inherit'] }
);
