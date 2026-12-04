import { parse } from '@babel/parser';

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
    plugins: path.endsWith('.ts') ? [['typescript', { dts: true }]] : [],
  });
  // A local `export { f }` also exposes its declaration; imports are routes.
  const localNames = new Set(
    ast.program.body
      .filter((node) => node.type === 'ExportNamedDeclaration' && !node.source)
      .flatMap((node) => node.specifiers.map((item) => item.local.name))
  );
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
  // Ignore examples in comments and strings. Preserve newlines for locations.
  const cleaned = source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|r(#+)?"[\s\S]*?"\1|"(?:\\.|[^"\\])*"/gu,
    (text) => text.replace(/[^\n]/gu, ' ')
  );
  return [
    ...cleaned.matchAll(
      /\bpub(?:\([^)]*\))?\s+(?:(?:async|const|unsafe|extern\s*)\s+)*fn\s+(\w+)/gu
    ),
  ].map((match) => ({
    name: match[1],
    kind: 'function',
    line: cleaned.slice(0, match.index).split('\n').length,
  }));
}
