import { name, node } from '../meta/tree.js';
import { librarySpellings } from '../meta/ontology.js';
import { closureWrites } from './rattle-types.js';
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

// Assignment is a unit-valued expression in Rattle. The outer statement
// reader owns the semicolon, including after a closure or a match.
export function nativeUpdate(parser, target) {
  if (
    parser.peek().type !== 'symbol' ||
    !closureWrites.has(parser.peek().value) ||
    ![
      'RattleDeref',
      'RattleProjection',
      'Method',
      'Name',
      'Index',
      'RattleTuple',
    ].includes(target.kind)
  ) {
    return target;
  }
  const operator = parser.next().value;
  parser.skipNewlines();
  return node('RattleUpdate', { target, operator, value: parser.expression() });
}

export function propertyAssignment(parser, expression) {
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
