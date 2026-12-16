import { reconstructConcrete } from '../translation/concrete-syntax.js';

// A single byte stream can have several incompatible tokenizations. Keep
// their original spans and index each shared fragment into every reading.
export function mergeGrammarSyntax(readings) {
  const [first] = readings;
  if (!first) {
    throw new Error('Expected at least one grammar reading');
  }
  const source = reconstructConcrete(first);
  const encoder = new globalThis.TextEncoder();
  const bytes = encoder.encode(source);
  const cuts = new Set([0]);
  const positions = readings.map((syntax) => {
    if (
      syntax.language !== first.language ||
      syntax.unit !== 'utf8' ||
      syntax.start !== 0 ||
      syntax.end !== bytes.length ||
      syntax.errors.length ||
      reconstructConcrete(syntax) !== source
    ) {
      throw new Error('Expected successful readings of the same source');
    }
    let position = 0;
    for (const leaf of syntax.children) {
      if (
        leaf.start !== position ||
        leaf.end <= position ||
        leaf.end - position !== encoder.encode(leaf.text).length
      ) {
        throw new Error('Invalid concrete leaf span');
      }
      cuts.add(leaf.end);
      position = leaf.end;
    }
    return 0;
  });
  const children = [];
  const decoder = new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  });
  let start = 0;
  for (const end of [...cuts].sort((a, b) => a - b).slice(1)) {
    const leaves = readings.map(({ children: tokens }, index) => {
      const current = positions[index];
      if (tokens[current].end === end) {
        positions[index]++;
      }
      return current;
    });
    const primary = first.children[leaves[0]];
    children.push({
      kind: primary.kind,
      type: primary.type,
      start,
      end,
      text: decoder.decode(bytes.subarray(start, end)),
      leaves,
    });
    start = end;
  }
  const productions = readings.flatMap((syntax, reading) =>
    syntax.productions.map((rule) => ({ ...rule, reading }))
  );
  return {
    kind: first.kind,
    language: first.language,
    unit: first.unit,
    start: 0,
    end: bytes.length,
    errors: [],
    children,
    productions,
    readings,
  };
}
