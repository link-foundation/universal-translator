import { workerData, parentPort } from 'node:worker_threads';
import { inspectProgram, translatePair } from './translate-pair.js';
import { registerStandard, standardsFromLino } from './saved-standards.js';
import { regionLink } from './region-map.js';
import { lineLink } from './line-map.js';
import { editVocabulary, editWords } from './standards.js';
import { compileCustomRules } from '../translation/custom-rules.js';
import { formatRules } from '../translation/rules-notation.js';
import { simplify } from './simplify.js';

// A new worker owns these registrations. User-defined languages never
// affect the host's catalogue or another request's interpretation.
function registerAll(standards) {
  const items =
    typeof standards === 'string' ? standardsFromLino(standards) : standards;
  if (!Array.isArray(items)) {
    throw new Error('"standards" must be an array or Links Notation text');
  }
  for (const item of items) {
    if (
      !['programming', 'natural'].includes(item?.kind) ||
      typeof item.source !== 'string'
    ) {
      throw new Error('Each standard needs a kind and a source');
    }
    const id = registerStandard(item);
    if (item.id !== undefined && id !== item.id) {
      throw new Error('The saved standard id differs from its source');
    }
    item.id = id;
    item.label ??= id;
  }
  return items;
}

function mappedSelection({ views, regionMap, lineMap }, selection) {
  const side = ['left', 'right'].indexOf(selection?.side);
  const regions = regionLink(
    regionMap,
    views.map((view) => view.source)
  );
  const positions = regions.positions[side];
  if (
    !positions ||
    !positions.valid(selection.start) ||
    !positions.valid(selection.end) ||
    selection.start > selection.end
  ) {
    throw new Error(
      'Expected a selection side (left or right) and ordered UTF-8 byte offsets'
    );
  }
  const range = positions.range(selection);
  const first = range.startLineNumber - 1;
  const last =
    range.endLineNumber -
    1 -
    Number(
      range.endColumn === 1 && range.endLineNumber > range.startLineNumber
    );
  return {
    side: side ? 'left' : 'right',
    ranges: regions.mapSelection(side, range),
    ...lineLink(lineMap).mapRange(side, first, last),
  };
}

function prepare({ task, request, standards = [], selection }) {
  if (task === 'simplify') {
    return { output: simplify(request.source, request.language) };
  }
  const items = registerAll(standards);
  if (task === 'rules') {
    compileCustomRules(request.rules);
    return { rules: request.rules, output: formatRules(request.rules) };
  }
  if (task === 'standards') {
    return request.words === true
      ? editWords(request)
      : editVocabulary(items, request);
  }
  if (task === 'execute') {
    return { views: [inspectProgram(request)] };
  }
  const pair = translatePair(request);
  if (selection !== undefined && !pair.error) {
    pair.selection = mappedSelection(pair, selection);
  }
  return pair;
}

if (parentPort && workerData) {
  try {
    parentPort.postMessage(await prepare(workerData));
  } catch (error) {
    parentPort.postMessage({ error: error.message });
  }
}
