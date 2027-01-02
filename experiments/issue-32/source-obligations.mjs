import { parse } from '@babel/parser';
import {
  librarySpellings,
  reaches,
  termsUnder,
  unsupportedReason,
} from '../../js/src/meta/ontology.js';

export const isDeclaration = (path) => /\.d\.m?ts$/u.test(path);

export function parseModule(source, path) {
  return parse(source, {
    createImportExpressions: true,
    sourceType: 'module',
    sourceFilename: path,
    plugins: isDeclaration(path) ? [['typescript', { dts: true }]] : [],
  });
}

// These forms occur in the engine and already have an ontology concept or
// are structural AST nodes. Their combinations can still fail in the reader.
const coreSyntax = new Set([
  'ArrayExpression',
  'ArrowFunctionExpression',
  'AssignmentExpression',
  'BinaryExpression',
  'BlockStatement',
  'BooleanLiteral',
  'BreakStatement',
  'CallExpression',
  'ClassBody',
  'ContinueStatement',
  'DirectiveLiteral',
  'ExpressionStatement',
  'ForOfStatement',
  'ForStatement',
  'FunctionDeclaration',
  'FunctionExpression',
  'Identifier',
  'IfStatement',
  'LogicalExpression',
  'NumericLiteral',
  'ObjectProperty',
  'Program',
  'ReturnStatement',
  'StringLiteral',
  'SwitchCase',
  'TemplateElement',
  'TemplateLiteral',
  'UnaryExpression',
  'UpdateExpression',
  'VariableDeclaration',
  'VariableDeclarator',
  'WhileStatement',
]);

const syntaxGaps = new Map(
  Object.entries({
    'module-import':
      'ImportDeclaration ImportDefaultSpecifier ImportNamespaceSpecifier ImportSpecifier ImportExpression',
    'module-export':
      'ExportNamedDeclaration ExportDefaultDeclaration ExportSpecifier',
    'module-reexport': 'ExportAllDeclaration ExportNamespaceSpecifier',
    'module-asset-import': 'ImportAttribute',
    'module-meta': 'MetaProperty',
    'module-state': 'Directive InterpreterDirective',
    'binding-pattern': 'ArrayPattern ObjectPattern',
    'parameter-initializer': 'AssignmentPattern',
    'variadic-arguments': 'RestElement',
    spread: 'SpreadElement',
    'dynamic-object': 'ObjectExpression ObjectMethod',
    'dynamic-property': 'MemberExpression',
    'prototype-object':
      'ClassDeclaration ClassExpression ClassMethod ClassProperty NewExpression Super ThisExpression',
    'conditional-value': 'ConditionalExpression',
    'sequence-value': 'SequenceExpression',
    'nullish-value': 'NullLiteral',
    'optional-chain': 'OptionalCallExpression OptionalMemberExpression',
    'async-function': 'AwaitExpression',
    'generator-function': 'YieldExpression',
    'regular-expression': 'RegExpLiteral',
    'tagged-template': 'TaggedTemplateExpression',
    'arbitrary-integer': 'BigIntLiteral',
    'switch-fallthrough': 'SwitchStatement',
    'do-while': 'DoWhileStatement',
    exception: 'ThrowStatement TryStatement CatchClause',
    'typescript-declaration':
      'TSArrayType TSBooleanKeyword TSDeclareFunction TSLiteralType TSNullKeyword TSNumberKeyword TSObjectKeyword TSParenthesizedType TSStringKeyword TSTupleType TSTypeAliasDeclaration TSTypeAnnotation TSTypeReference TSUndefinedKeyword TSUnknownKeyword TSVoidKeyword',
    'typescript-generic':
      'TSExpressionWithTypeArguments TSInterfaceHeritage TSTypeParameter TSTypeParameterDeclaration TSTypeParameterInstantiation',
    'typescript-structural-type':
      'TSDeclareMethod TSFunctionType TSIndexSignature TSInterfaceBody TSInterfaceDeclaration TSMethodSignature TSPropertySignature TSTypeLiteral',
    'typescript-composed-type': 'TSIntersectionType TSUnionType',
    'typescript-type-projection':
      'TSImportType TSIndexedAccessType TSMappedType TSQualifiedName TSTypeOperator TSTypeQuery',
  }).flatMap(([concept, types]) =>
    types.split(' ').map((type) => [type, concept])
  )
);

const bitwise = new Set([
  '&',
  '|',
  '^',
  '~',
  '<<',
  '>>',
  '>>>',
  '|=',
  '&=',
  '^=',
  '<<=',
  '>>=',
  '>>>=',
]);
const coercive = new Set([
  '+',
  '==',
  '!=',
  '&&',
  '||',
  '||=',
  '&&=',
  '!',
  'typeof',
  'delete',
  'in',
  'instanceof',
]);
const namespaces = new Set([
  'Array',
  'BigInt',
  'Boolean',
  'Buffer',
  'console',
  'Date',
  'Error',
  'globalThis',
  'Intl',
  'JSON',
  'Math',
  'Number',
  'Object',
  'process',
  'Promise',
  'Reflect',
  'RegExp',
  'String',
  'Symbol',
  'Uint8Array',
  'URL',
]);
const intrinsicCalls = new Set([
  'BigInt',
  'Boolean',
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'Number',
  'String',
  'decodeURIComponent',
  'encodeURIComponent',
  'structuredClone',
]);
const bindingFamilies = new Map([
  ['Map', 'keyed-collection'],
  ['Set', 'keyed-collection'],
  ['WeakMap', 'weak-collection'],
  ['WeakSet', 'weak-collection'],
  ['JSON', 'json-codec'],
  ['Buffer', 'byte-buffer'],
  ['Uint8Array', 'byte-buffer'],
]);
const knownBindings = new Set(
  termsUnder('library-member').flatMap((term) =>
    ['call', 'method', 'property', 'format', 'wrapper'].flatMap((form) =>
      librarySpellings(term, form, 'javascript')
    )
  )
);

function staticMember(node) {
  const { object, property, computed } = node;
  if (
    object.type !== 'Identifier' ||
    !(namespaces.has(object.name) || bindingFamilies.has(object.name))
  ) {
    return undefined;
  }
  const member = computed ? property.value : property.name;
  return typeof member === 'string' ? `${object.name}.${member}` : undefined;
}

const moduleLinks = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
]);
const memberExpressions = new Set([
  'MemberExpression',
  'OptionalMemberExpression',
]);
const invocations = new Set([
  'CallExpression',
  'OptionalCallExpression',
  'NewExpression',
]);

function inspectModule(node, parent, add) {
  if (node.type === 'ExportNamedDeclaration' && node.source) {
    add('module-reexport');
  }
  if (
    moduleLinks.has(node.type) &&
    node.source &&
    !node.source.value.startsWith('.')
  ) {
    add('module-host-import', node.source.value);
  }
  if (
    node.type === 'VariableDeclaration' &&
    ['Program', 'ExportNamedDeclaration'].includes(parent?.type)
  ) {
    add('module-state');
  }
}

function inspectRuntime(node, parent, add) {
  if (node.async) {
    add('async-function');
  }
  if (node.generator) {
    add('generator-function');
  }
  if (node.name === 'undefined' || ['??', '??='].includes(node.operator)) {
    add('nullish-value');
  }
  if (bitwise.has(node.operator)) {
    add('bitwise-number', node.operator);
  }
  if (coercive.has(node.operator)) {
    add('javascript-coercion', node.operator);
  }
  if (node.operator === '===' || node.operator === '!==') {
    add('javascript-strict-equality', node.operator);
  }
  if (node.type === 'SpreadElement' && invocations.has(parent.type)) {
    add('variadic-arguments');
  }
}

function intrinsicBinding(node) {
  if (memberExpressions.has(node.type)) {
    return staticMember(node);
  }
  if (
    invocations.has(node.type) &&
    node.callee.type === 'Identifier' &&
    (intrinsicCalls.has(node.callee.name) ||
      bindingFamilies.has(node.callee.name))
  ) {
    return node.callee.name;
  }
  return undefined;
}

function inspect(node, parent, add) {
  const concept = syntaxGaps.get(node.type);
  if (concept) {
    add(concept);
  } else if (!coreSyntax.has(node.type)) {
    throw new Error(
      `Unclassified source syntax ${node.type} at line ${node.loc.start.line}`
    );
  }
  inspectModule(node, parent, add);
  inspectRuntime(node, parent, add);
  const binding = intrinsicBinding(node);
  if (binding && !knownBindings.has(binding)) {
    add(
      bindingFamilies.get(binding.split('.')[0]) ?? 'standard-runtime-binding',
      binding
    );
  }
}

// Inventory the whole parsed source even if the translation reader fails at
// its first token. Spans are source lines, and distinct member spellings stay
// visible so a later lowering can be checked against the actual corpus.
export function sourceObligations(program, declaration) {
  const gaps = new Map();
  function visit(value, parent) {
    if (Array.isArray(value)) {
      value.forEach((child) => visit(child, parent));
    } else if (value && typeof value.type === 'string') {
      const { start, end } = value.loc;
      const add = (concept, spelling) => {
        if (!gaps.has(concept)) {
          const reason = unsupportedReason(concept, 'rust');
          if (!reaches(concept, 'capability') || !reason) {
            throw new Error(
              `Missing ontology capability or Rust reason for ${concept}`
            );
          }
          gaps.set(concept, {
            concept,
            reason,
            lines: new Set(),
            spellings: new Set(),
          });
        }
        const gap = gaps.get(concept);
        gap.lines.add(
          start.line === end.line
            ? String(start.line)
            : `${start.line}–${end.line}`
        );
        if (spelling !== undefined) {
          gap.spellings.add(spelling);
        }
      };
      if (value.type === 'Program' && declaration) {
        add('typescript-declaration');
      }
      inspect(value, parent, add);
      for (const [key, child] of Object.entries(value)) {
        if (!key.endsWith('Comments')) {
          visit(child, value);
        }
      }
    }
  }
  visit(program);
  return [...gaps.keys()].sort().map((concept) => {
    const gap = gaps.get(concept);
    return {
      ...gap,
      lines: [...gap.lines],
      spellings: [...gap.spellings].sort(),
    };
  });
}
