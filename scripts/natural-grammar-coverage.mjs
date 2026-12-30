#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  naturalLanguage,
  naturalLanguageIds,
} from '../js/src/natural/catalog.js';
import { productionSchema } from '../js/src/meta/natural-syntax.js';
import { writeProductionCoverage } from './grammar-production-coverage.mjs';

function checkSlots(id, production, variants, spec) {
  const expected = [...spec.captures.keys()].sort();
  for (const variant of variants) {
    const slots = variant
      .filter((token) => token.type === 'slot')
      .map((token) => token.value)
      .sort();
    if (
      slots.length !== expected.length ||
      slots.some((value, index) => value !== expected[index])
    ) {
      throw new Error(`${id} has invalid captures for ${production}`);
    }
  }
}

export function naturalCoverage(id, profile = naturalLanguage(id)) {
  const concepts = [];
  const absent = [];
  for (const [production, spec] of productionSchema) {
    const present =
      production === 'note'
        ? profile.note
        : profile.compiled[production]?.length;
    if (present) {
      if (production !== 'note') {
        checkSlots(id, production, profile.compiled[production], spec);
      }
      concepts.push({ production, concept: spec.meaning });
    } else if (spec.required) {
      throw new Error(`${id} lacks required production ${production}`);
    } else {
      absent.push(production);
    }
  }
  return {
    report: { language: id, concepts, surface: [], unmapped: [] },
    absent,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const output = process.argv[2];
  if (!output) {
    throw new Error('Expected an output directory');
  }
  const profiles = [];
  for (const id of naturalLanguageIds()) {
    const directory = join(output, id);
    await mkdir(directory, { recursive: true });
    const { report, absent } = naturalCoverage(id);
    const counts = await writeProductionCoverage(directory, {
      basis: 'compiled',
      report,
    });
    profiles.push({ id, ...counts, absent });
  }
  await writeFile(
    join(output, 'report.json'),
    `${JSON.stringify(profiles, null, 2)}\n`
  );
  console.log(`${profiles.length} controlled profiles checked`);
}
