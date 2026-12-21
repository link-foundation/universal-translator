import { parse } from '@babel/parser';
import { maskRust } from './rust-tokens.mjs';
import { traitMethods } from './rust-public.mjs';

function bindingNames(node) {
  if (!node) {
    return [];
  }
  if (node.type === 'Identifier') {
    return [node.name];
  }
  if (node.type === 'ObjectPattern') {
    return node.properties.flatMap((item) =>
      bindingNames(item.value ?? item.argument)
    );
  }
  if (node.type === 'ArrayPattern') {
    return node.elements.flatMap(bindingNames);
  }
  return bindingNames(node.left ?? node.argument);
}

function declarationSymbols(item) {
  const names = bindingNames(item.id);
  if (!names.length) {
    names.push('default');
  }
  const symbols = names.map((name) => ({
    name,
    kind: /Rules$/u.test(name) ? 'rule-set' : declarationKind(item),
    line: item.loc.start.line,
  }));
  // Includes TypeScript interfaces describing factory and translator methods.
  for (const member of item.body?.body ?? []) {
    const name = member.key?.name ?? member.key?.value;
    if (
      name &&
      member.accessibility !== 'private' &&
      member.key.type !== 'PrivateName'
    ) {
      symbols.push({
        name: `${names[0]}.${name}`,
        kind: member.type,
        line: member.loc.start.line,
      });
    }
  }
  return symbols;
}

function declarationKind(item) {
  return /Function/u.test(item.type) || /Function/u.test(item.init?.type ?? '')
    ? 'function'
    : item.type;
}

function exportSymbols(node) {
  const declaration = node.declaration;
  const declarations =
    declaration?.declarations ?? (declaration ? [declaration] : []);
  const symbols = declarations.flatMap(declarationSymbols);
  for (const item of node.specifiers ?? []) {
    symbols.push({
      name: item.exported.name ?? item.exported.value,
      kind: 'reexport',
    });
  }
  if (node.type === 'ExportAllDeclaration') {
    symbols.push({ name: `* from ${node.source.value}`, kind: 'reexport' });
  }
  return symbols;
}

export function javascriptSymbols(source, path) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: /\.m?ts$/u.test(path)
      ? [['typescript', { dts: /\.d\.m?ts$/u.test(path) }]]
      : [],
  });
  // A local `export { f }` also exposes its declaration; imports are routes.
  const localNames = new Set(
    ast.program.body
      .filter((node) => node.type === 'ExportNamedDeclaration' && !node.source)
      .flatMap((node) => node.specifiers.map((item) => item.local.name))
  );
  // The ES5 common library publishes its named functions as one static object.
  if (path.endsWith('.cjs')) {
    for (const { expression } of ast.program.body) {
      if (
        expression?.type === 'AssignmentExpression' &&
        expression.left.object?.name === 'module' &&
        expression.left.property?.name === 'exports' &&
        expression.right.type === 'ObjectExpression'
      ) {
        for (const { value } of expression.right.properties) {
          if (value?.type === 'Identifier') {
            localNames.add(value.name);
          }
        }
      }
    }
  }
  return ast.program.body.flatMap((node) => {
    if (node.type.startsWith('Export')) {
      return exportSymbols(node);
    }
    const declarations = node.declarations ?? [node];
    return declarations
      .filter((item) =>
        bindingNames(item.id).some((name) => localNames.has(name))
      )
      .flatMap(declarationSymbols);
  });
}

export function rustSymbols(source) {
  const cleaned = maskRust(source);
  const functions = [
    ...cleaned.matchAll(
      /\bpub(?:\([^)]*\))?\s+(?:(?:async|const|unsafe|extern)\s+)*fn\s+(\w+)/gu
    ),
  ].map((match) => ({
    name: match[1],
    kind: 'function',
    line: cleaned.slice(0, match.index).split('\n').length,
  }));
  return [...functions, ...traitMethods(cleaned)].sort(
    (a, b) => a.line - b.line
  );
}
