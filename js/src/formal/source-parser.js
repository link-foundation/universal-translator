// Parsing and library contracts retain a separate lossless concrete record.
import { tokenize } from './lexer.js';
import { objpakSource, objpakConcrete } from './objpak-reader.js';
import { realPrintingSource } from './real-printing.js';
import { textOperationSource } from './text-operations.js';
import { sqlValueSource } from './sql-values.js';
import {
  concreteParser,
  concreteSyntax,
} from '../translation/concrete-syntax.js';
import { registerOrigins } from '../translation/source-origins.js';

export function parseSource(source, syntax, LanguageParser) {
  const textLibrary = textOperationSource(source, syntax);
  const sqlLibrary = sqlValueSource(textLibrary.source, syntax);
  const realLibrary = realPrintingSource(sqlLibrary.source, syntax);
  const library = objpakSource(realLibrary.source, syntax.id, syntax);
  const tokens = tokenize(library.source, syntax);
  const { parser, locations } = concreteParser(
    new LanguageParser(tokens, syntax),
    source
  );
  const tree = parser.program();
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
  if (textLibrary.bindings.length) {
    tree.textOperationBindings = textLibrary.bindings;
  }
  registerOrigins(tree, locations, source);
  const concreteTokens = tokens.filter(
    ({ rawSpan }) =>
      ![
        ...library.definitions,
        ...textLibrary.definitions,
        ...sqlLibrary.definitions,
        ...realLibrary.definitions,
      ].some(
        ([start, end]) => rawSpan && rawSpan[0] >= start && rawSpan[1] <= end
      )
  );
  return {
    ...tree,
    syntax: [
      [library, undefined],
      [sqlLibrary, 'sqlValueLibrary'],
      [realLibrary, 'realPrintingLibrary'],
      [textLibrary, 'textOperationLibrary'],
    ].reduce(
      (concrete, [entry, kind]) =>
        objpakConcrete(concrete, source, entry.definitions, kind),
      concreteSyntax(source, syntax.id, concreteTokens, tree, locations)
    ),
  };
}
