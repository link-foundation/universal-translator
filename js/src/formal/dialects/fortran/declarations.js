// The meta type of a declaration's first word.
export const typeWords = {
  integer: 'integer',
  real: 'real',
  logical: 'boolean',
  character: 'text',
};

const assumedLengthCharacter = /^\((?:len=)?\*\)(?:,intent\(in\))?$/u;
export const controlCharacters = [
  ['\0', 'ut_text_nul', 'c_null_char'],
  ['\r', 'ut_text_cr', 'c_carriage_return'],
  ['\t', 'ut_text_tab', 'c_horizontal_tab'],
];
const characterImportPrefix = [
  ',',
  'intrinsic',
  '::',
  'iso_c_binding',
  ',',
  'only',
  ':',
];

export const fortranScope = (hostScope) => ({
  types: Object.create(null),
  boxedArrays: new Set(),
  byteText: new Set(),
  defaultIntegers: new Set(),
  intrinsics: new Set(),
  characterAliases: new Map(hostScope?.characterAliases),
  errorAliases: new Set(hostScope?.errorAliases),
  ordinaryDo: new Set(),
  steppedDo: new Set(),
});

export function readCharacterImport(parser, scope) {
  const alias = parser.peek(characterImportPrefix.length);
  const suffix = characterImportPrefix.length + 1;
  if (
    !characterImportPrefix.every((token, offset) => parser.is(token, offset)) ||
    alias.type !== 'name' ||
    !parser.is('=>', suffix) ||
    !['newline', 'comment'].includes(parser.peek(suffix + 2).type)
  ) {
    return false;
  }
  const control = controlCharacters.find(([, , name]) =>
    parser.is(name, suffix + 1)
  );
  if (!control) {
    return false;
  }
  scope.characterAliases.set(alias.value.toLowerCase(), control[0]);
  parser.position += suffix + 2;
  return true;
}

export function readErrorImport(parser, scope) {
  const moduleOffset = parser.is(',') ? 3 : Number(parser.is('::'));
  if (
    (moduleOffset === 3 &&
      (!parser.is('intrinsic', 1) || !parser.is('::', 2))) ||
    !['iso_fortran_env', ',', 'only', ':'].every((token, offset) =>
      parser.is(token, moduleOffset + offset)
    )
  ) {
    return false;
  }
  const aliasOffset = moduleOffset + 4;
  const alias = parser.peek(aliasOffset);
  const renamed = parser.is('=>', aliasOffset + 1);
  const unitOffset = aliasOffset + (renamed ? 2 : 0);
  if (
    alias.type !== 'name' ||
    !parser.is('error_unit', unitOffset) ||
    !['newline', 'comment'].includes(parser.peek(unitOffset + 1).type)
  ) {
    return false;
  }
  scope.errorAliases.add(alias.value.toLowerCase());
  parser.position += unitOffset + 1;
  return true;
}

function isArrayShape(parser) {
  return parser.is('(') && parser.is(':', 1) && parser.is(')', 2);
}

export function readDeclaration(parser, scope) {
  const head = parser.next().value.toLowerCase();
  const type = typeWords[head];
  let modifiers = '';
  while (!parser.accept('::')) {
    modifiers += parser.next().value.toLowerCase();
  }
  const arrayType = {
    integer: 'array',
    real: 'array<real>',
    character: 'array<text>',
    type: modifiers.startsWith('(ut_key)') ? 'array<text>' : undefined,
  }[head];
  do {
    const binding = parser.expectName().toLowerCase();
    const shapeSuffix = arrayType && isArrayShape(parser);
    if (shapeSuffix) {
      parser.position += 3;
    }
    const bindingType =
      arrayType && (shapeSuffix || modifiers.includes(',dimension(:)'))
        ? arrayType
        : type;
    recordBinding(scope, binding, bindingType, head, modifiers);
  } while (parser.accept(','));
}

function recordBinding(scope, binding, bindingType, head, modifiers) {
  const {
    types,
    byteText,
    defaultIntegers,
    intrinsics,
    characterAliases,
    errorAliases,
  } = scope;
  types[binding] = bindingType;
  if (head === 'type' && bindingType === 'array<text>') {
    scope.boxedArrays.add(binding);
  }
  characterAliases.delete(binding);
  errorAliases.delete(binding);
  if (bindingType === 'integer' && modifiers === '') {
    defaultIntegers.add(binding);
  }
  if (head === 'intrinsic') {
    intrinsics.add(binding);
  }
  if (
    head === 'character' &&
    assumedLengthCharacter.test(modifiers) &&
    bindingType === 'text'
  ) {
    byteText.add(binding);
  }
}
