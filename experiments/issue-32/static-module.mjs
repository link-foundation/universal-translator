import { emitRustTextArrayConstant } from '../../js/src/formal/emitter.js';

function staticExport(file) {
  const [item] = file.program.body;
  if (
    file.program.directives.length ||
    file.program.interpreter ||
    file.program.body.length !== 1 ||
    item.type !== 'ExportNamedDeclaration' ||
    !file.comments.every(
      (comment) => comment.type === 'CommentLine' && comment.end < item.start
    )
  ) {
    return undefined;
  }
  const declaration = item?.declaration;
  if (declaration?.kind !== 'const' || declaration.declarations.length !== 1) {
    return undefined;
  }
  const [{ id, init }] = declaration.declarations;
  if (id.type === 'Identifier' && /^[A-Z][A-Z_0-9]*$/u.test(id.name)) {
    return { name: id.name, init };
  }
  return undefined;
}

function frozenTextValues(call) {
  if (call?.type !== 'CallExpression' || call.arguments.length !== 1) {
    return undefined;
  }
  const { callee } = call;
  const [array] = call.arguments;
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.object.name !== 'Object' ||
    callee.property.name !== 'freeze' ||
    array.type !== 'ArrayExpression' ||
    !array.elements.every((element) => element?.type === 'StringLiteral')
  ) {
    return undefined;
  }
  const values = array.elements.map((element) => element.value);
  return values.every((value) => value.isWellFormed()) ? values : undefined;
}

// The closed module profile has one binding and no initialization effects
// other than freezing a newly constructed string array.
export function translateStaticModule(file, translator) {
  const binding = staticExport(file);
  const values = frozenTextValues(binding?.init);
  if (!values) {
    return undefined;
  }
  const meta = translator.toMeta(
    `const values = ${JSON.stringify(values)};`,
    'javascript'
  ).main.statements[0]?.value;
  if (
    meta?.kind !== 'ArrayLiteral' ||
    meta.elements.length !== values.length ||
    !meta.elements.every(
      (element, index) =>
        element.kind === 'Text' && element.value === values[index]
    )
  ) {
    return undefined;
  }
  return [
    ...file.comments.map(({ value }) => `//!${value.trimEnd()}`),
    emitRustTextArrayConstant(binding.name, meta),
    '',
  ].join('\n');
}
