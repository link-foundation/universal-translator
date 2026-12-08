#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import {
  javascriptEngine,
  selectTaskShard,
} from '../../scripts/check-rosetta.mjs';
import {
  fetchPinnedRevisions,
  readCatalog,
} from '../../scripts/rosetta-catalog.mjs';
import { extractSolutions } from '../../scripts/rosetta-code.mjs';

const maximumCandidateBytes = 32 * 1024;
const maximumCandidateLines = 400;

function inspectLanguage(blocks, sourceLanguage, engine) {
  const result = {
    blocks: blocks.length,
    translated: 0,
    equivalent: 0,
    limited: 0,
    firstEquivalent: null,
  };
  for (const [index, code] of blocks.entries()) {
    if (
      Buffer.byteLength(code) > maximumCandidateBytes ||
      code.split('\n').length - 1 > maximumCandidateLines
    ) {
      result.limited += 1;
      continue;
    }
    try {
      const generated = engine.translate(code, sourceLanguage, 'javascript');
      result.translated += 1;
      engine.assertMeaning(code, generated, sourceLanguage, 'javascript');
      result.equivalent += 1;
      result.firstEquivalent ??= index + 1;
    } catch {
      // The public report records counts and block positions, without copying
      // upstream program text from diagnostics that quote it.
    }
  }
  return result;
}

export function inspectRevision({ wikitext, ...task }, engine) {
  const candidates = extractSolutions(wikitext);
  return {
    ...task,
    languages: Object.fromEntries(
      Object.entries(candidates)
        .sort(([left], [right]) => left.localeCompare(right, 'en'))
        .map(([language, blocks]) => [
          language,
          inspectLanguage(blocks, language, engine),
        ])
    ),
  };
}

function selectTasks(catalog, selector) {
  if (selector.includes('/')) {
    return selectTaskShard(catalog, selector);
  }
  const pageIds = new Set(selector.split(',').map(Number));
  const selected = catalog.filter(({ pageid }) => pageIds.has(pageid));
  if (selected.length !== pageIds.size) {
    throw new Error('Provide pinned page IDs or a shard as INDEX/COUNT');
  }
  return selected;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [selector, ...rest] = process.argv.slice(2);
  if (!selector || rest.length) {
    throw new Error(
      'Usage: node experiments/issue-57-session/rosetta-pinned-coverage.mjs PAGE[,PAGE...]|INDEX/COUNT'
    );
  }
  const tasks = selectTasks(await readCatalog(), selector);
  const engine = javascriptEngine();
  for await (const revision of fetchPinnedRevisions(tasks)) {
    console.log(JSON.stringify(inspectRevision(revision, engine)));
  }
}
