import { readRegexQuery } from './regex-sql.js';
import { readDartAsync } from './dart-async.js';
import { readScalarSelection } from '../meta/scalar-selections.js';
import { readAgda } from '../meta/agda-reader.js';
import { readLookup } from './sqlite-lookup.js';
import { readReduction } from './real-reductions.js';
import { resolveRegexTests } from './regex-operations.js';
import { readPointerUnit } from './c-pointers.js';
import { pointerAliases } from './pointer-aliases.js';
import { recoverPythonTests } from './python-recovery.js';
// Parsing and library contracts retain a separate lossless concrete record.
import {
  validateConstantWrites,
  validateLiteralConstants,
} from './constant-writes.js';
import { validateLoopControl } from '../meta/loop-control.js';
import { validateDAppends } from './c-array-growth.js';
import { bindCrystalReferences, validateDReferences } from './callbacks.js';
import { tokenize } from './lexer.js';
import { validateRestCalls } from './variadic.js';
import { validateResults } from './function-results.js';
import { lowerNamedParameters } from './named-parameters.js';
import { lowerClosureLists } from './closure-lists.js';
import { threadState } from './stateful-closures.js';
import { flattenRectangles } from './rectangular-arrays.js';
import { cArrayLengthSource, readCArrayLengths } from './c-array-lengths.js';
import {
  subprogramSource,
  readSubprogramClosures,
} from './subprogram-closures.js';
import { objpakSource, objpakConcrete } from './objpak-reader.js';
import { binary64Source, realPrintingSource } from './real-printing.js';
import {
  assertCompleteRandomDraws,
  completeDrawLanguages,
  isRandomRuntimeBinding,
  runtimeOperationSource,
} from './runtime-operations.js';
import { textBuildingSource } from './text-building.js';
import { sqlValueSource } from './sql-values.js';
import { rangeRuntimeSource } from './stepped-range.js';
import {
  concreteParser,
  concreteSyntax,
} from '../translation/concrete-syntax.js';
import { registerOrigins } from '../translation/source-origins.js';

export function readProgram(source, syntax, parserFor) {
  return (
    readReduction(source, syntax.id) ??
    readRegexQuery(source, syntax.id) ??
    readLookup(source, syntax.id) ??
    readScalarSelection(source, syntax.id, syntax.version) ??
    readAgda(source, syntax.id) ??
    parseSource(readDartAsync(source, syntax), syntax, parserFor(syntax))
  );
}

export function sourceLibraries(source, syntax) {
  const arrayLengths = cArrayLengthSource(source, syntax);
  const closures = subprogramSource(arrayLengths.source, syntax.id);
  const textLibrary = textBuildingSource(closures.source, syntax);
  const runtimeOperations = runtimeOperationSource(textLibrary.source, syntax, [
    '',
    ...textLibrary.bindings,
  ]);
  const sqlLibrary = sqlValueSource(runtimeOperations.source, syntax);
  const realLibrary = realPrintingSource(sqlLibrary.source, syntax);
  const binary64 = binary64Source(realLibrary.source, syntax);
  const rangeLibrary = rangeRuntimeSource(binary64.source, syntax);
  const library = objpakSource(rangeLibrary.source, syntax.id, syntax);
  const definitions = [
    ...library.definitions,
    ...arrayLengths.definitions,
    ...closures.definitions,
    ...runtimeOperations.definitions,
    ...sqlLibrary.definitions,
    ...realLibrary.definitions,
    ...binary64.definitions,
    ...rangeLibrary.definitions,
    ...textLibrary.definitions,
  ];
  return {
    arrayLengths,
    closures,
    textLibrary,
    runtimeOperations,
    sqlLibrary,
    realLibrary,
    binary64,
    rangeLibrary,
    library,
    definitions,
  };
}

export function parseSource(source, syntax, LanguageParser) {
  const {
    arrayLengths,
    closures,
    textLibrary,
    runtimeOperations,
    sqlLibrary,
    realLibrary,
    binary64,
    rangeLibrary,
    library,
    definitions,
  } = sourceLibraries(source, syntax);
  const parsed = readSyntax({
    source,
    syntax,
    library,
    runtimeOperations,
    closures,
    LanguageParser,
  });
  if (parsed.unit) {
    return parsed.unit;
  }
  const { tree, tokens, pointers, parser, locations } = parsed;
  attachBindings(tree, pointers);
  validateResults(parser);
  validateRestCalls(parser);
  validateDReferences(tree, parser);
  bindCrystalReferences(tree, parser);
  resolveRegexTests(tree, syntax.id, tokens);
  if (
    completeDrawLanguages.has(syntax.id) &&
    runtimeOperations.bindings.length
  ) {
    const draws = new Set(
      runtimeOperations.bindings.filter(isRandomRuntimeBinding)
    );
    if (draws.size) {
      // The Ada reader discards output layout arguments.
      const sourceDraws =
        syntax.id === 'ada'
          ? tokens.filter(
              ({ type, value }) =>
                type === 'name' && draws.has(value.toLowerCase())
            ).length
          : undefined;
      assertCompleteRandomDraws(
        tree,
        syntax.id,
        (current) =>
          current.kind === 'Call' && draws.has(current.callee?.toLowerCase()),
        sourceDraws
      );
    }
  }
  if (library.bindings.length) {
    tree.objpakBindings = library.bindings;
  }
  if (sqlLibrary.bindings.length) {
    tree.sqlValueBindings = sqlLibrary.bindings;
  }
  if (sqlLibrary.betweenBindings.length) {
    tree.sqlBetweenBindings = sqlLibrary.betweenBindings;
  }
  if (sqlLibrary.inBindings.length) {
    tree.sqlInBindings = sqlLibrary.inBindings;
  }
  if (realLibrary.bindings.length) {
    tree.realPrintingBindings = realLibrary.bindings;
  }
  if (binary64.bindings.length) {
    tree.binary64Bindings = binary64.bindings;
  }
  if (textLibrary.bindings.length) {
    tree.textBuildingBindings = textLibrary.bindings;
  }
  if (runtimeOperations.bindings.length) {
    tree.textOperationBindings = runtimeOperations.bindings;
  }
  if (rangeLibrary.bindings.length) {
    tree.steppedRangeBindings = rangeLibrary.bindings;
  }
  registerOrigins(tree, locations, source);
  validateDAppends(tree, syntax.id, tokens);
  validateLoopControl(tree);
  validateConstantWrites(tree, syntax.id);
  validateLiteralConstants(tree, parser.literalConstants, tokens);
  const concreteTokens = tokens.filter(
    ({ rawSpan }) =>
      !definitions.some(
        ([start, end]) => rawSpan && rawSpan[0] >= start && rawSpan[1] <= end
      )
  );
  return {
    ...readSubprogramClosures(
      readCArrayLengths(tree, arrayLengths),
      closures,
      syntax.id
    ),
    syntax: [
      [library, undefined],
      [arrayLengths, 'cArrayLengthLibrary'],
      [closures, 'subprogramClosureLibrary'],
      [sqlLibrary, 'sqlValueLibrary'],
      [realLibrary, 'realPrintingLibrary'],
      [binary64, 'binary64Library'],
      [textLibrary, 'textBuildingLibrary'],
      [runtimeOperations, 'textOperationLibrary'],
      [rangeLibrary, 'steppedRangeLibrary'],
    ].reduce(
      (concrete, [entry, kind]) =>
        objpakConcrete(concrete, source, entry.definitions, kind),
      concreteSyntax(source, syntax.id, concreteTokens, tree, locations)
    ),
  };
}

function attachBindings(tree, pointers) {
  if (pointers.bindings) {
    tree.pointerBindings = pointers.bindings;
  }
}

function readSyntax({
  source,
  syntax,
  library,
  runtimeOperations,
  closures,
  LanguageParser,
}) {
  // Only retry syntax failures. A rejected library contract must
  // never turn into a successful reading of the same tokens.
  let tokens;
  try {
    tokens = tokenize(library.source, syntax);
  } catch (error) {
    return retryPointer(source, library.source, syntax, error);
  }
  const pointers = pointerAliases(tokens, syntax.id);
  const named = lowerNamedParameters(
    flattenRectangles(
      recoverPythonTests(pointers.tokens, syntax.id),
      syntax.id
    ),
    syntax.id
  );
  const { parser, locations } = concreteParser(
    new LanguageParser(
      threadState(lowerClosureLists(named, syntax.id), syntax.id),
      syntax
    ),
    source
  );
  if (syntax.id === 'bash') {
    parser.randomDrawBindings = new Set(
      runtimeOperations.bindings.filter(isRandomRuntimeBinding)
    );
  }
  parser.closureHandles = closures.definitions.length > 0;
  let tree;
  try {
    tree = parser.program();
  } catch (error) {
    return retryPointer(source, library.source, syntax, error);
  }
  if (syntax.id === 'c' && source.trim() === 'continue;') {
    return { unit: readPointerUnit(source, syntax) };
  }
  return { tree, tokens, pointers, parser, locations };
}

function retryPointer(source, masked, syntax, error) {
  if (source === masked) {
    const unit = readPointerUnit(source, syntax);
    if (unit) {
      return { unit };
    }
  }
  throw error;
}
