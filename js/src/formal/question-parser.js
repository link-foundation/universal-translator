import { name, node } from '../meta/tree.js';
import { librarySpellings } from '../meta/ontology.js';
import { SyntaxError } from './lexer.js';

export function questionSuffix(parser, expression) {
  if (parser.syntax.id !== 'python' || !parser.accept('?')) {
    return expression;
  }
  parser.expect('?');
  if (expression.kind !== 'Name') {
    throw new SyntaxError(
      'Detailed inspection requires an entity name',
      parser.peek().line
    );
  }
  return node('Question', { aspect: 'details', subject: expression });
}

export function nativeStore(parser, expression) {
  return (
    parser.syntax.preserveBorrows &&
    (['RattleDeref', 'RattleProjection', 'Method'].includes(expression.kind) ||
      (expression.kind === 'Name' && expression.name.includes('.')))
  );
}

export function propertyAssignment(parser, expression, operator) {
  if (nativeStore(parser, expression)) {
    const value = parser.expression();
    parser.endStatement();
    return node('RattleStore', { target: expression, operator, value });
  }
  const property =
    expression.kind === 'Name'
      ? /^(.*)\.([\p{L}_][\p{L}\p{N}_]*)$/u.exec(expression.name)
      : undefined;
  const object = property ? name(property[1]) : expression.receiver;
  const field = property?.[2] ?? expression.name;
  if (!object || !['Name', 'Method'].includes(expression.kind)) {
    throw new SyntaxError(
      'Expected an assignable property',
      parser.peek().line
    );
  }
  const value = parser.expression();
  parser.endStatement();
  const member = 'library-documentation-write';
  const language = parser.syntax.family ?? parser.syntax.id;
  const documentation = librarySpellings(member, 'property', language).includes(
    field
  );
  return node('PropertyAssignment', {
    object,
    property: field,
    value,
    ...(documentation && {
      library: member,
      sourceMember: `${object.name ?? ''}.${field}`,
    }),
  });
}
