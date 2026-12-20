// These links describe requests only. A matching list of public names does
// not prove identity of the original bindings or equivalent initialization.
import { posix } from 'node:path';
import { bindingLinks, linkModules, readSource } from './module-bindings.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link, formatNested } from 'links-notation';
import { parseLinks } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';

const leaf = (name) => new Link(name);
const spelling = (name) => name.name ?? name.value;

function request(node) {
  const values = [new Link('path', [leaf(node.source.value)])];
  if (node.type === 'ExportAllDeclaration') {
    values.push(new Link('module-export', [leaf('*')]));
  } else {
    for (const specifier of node.specifiers) {
      const local =
        specifier.type === 'ExportNamespaceSpecifier'
          ? '*namespace*'
          : spelling(specifier.local);
      values.push(
        new Link('module-export', [
          leaf(local),
          leaf(spelling(specifier.exported)),
        ])
      );
    }
  }
  return new Link('module-reexport', values);
}

function pure(node) {
  return (
    ['ExportAllDeclaration', 'ExportNamedDeclaration'].includes(node.type) &&
    node.source?.value &&
    !node.attributes?.length &&
    node.exportKind !== 'type' &&
    (node.type === 'ExportAllDeclaration' ||
      (node.specifiers.length > 0 &&
        node.specifiers.every(
          (s) =>
            s.exportKind !== 'type' &&
            s.local?.type !== 'StringLiteral' &&
            ['ExportSpecifier', 'ExportNamespaceSpecifier'].includes(s.type)
        )))
  );
}

export function forwardingRequests(program) {
  if (
    !program.body.length ||
    program.directives.length ||
    program.interpreter ||
    !program.body.every(pure)
  ) {
    return undefined;
  }
  for (const name of ['module-reexport', 'module-export']) {
    if (!reaches(name, 'source-capability')) {
      throw new Error(`Unknown source concept ${name}`);
    }
  }
  const links = program.body.map(request);
  const document = formatNested(links);
  if (!isDeepStrictEqual(parseLinks(document), links)) {
    throw new Error('Links failed to preserve forwarding requests');
  }
  return document;
}

// Record direct runtime origins only for repository JS files whose
// audited bytes still match. A declaration requires its own type resolver.
// No transitive traversal or execution during an unsupported-module audit.
export function directForwarding(path, source, program) {
  const local =
    /^(?:js\/src|common-library|vendor\/meta-language-grammar\/src)\/(?:[\w-]+\/)*[\w-]+\.m?js$/u;
  if (!local.test(path)) {
    return undefined;
  }
  try {
    if (readSource(path) !== source) {
      return undefined;
    }
    const files = new Map([[path, source]]);
    for (const node of program.body) {
      const target = posix.join(posix.dirname(path), node.source.value);
      if (!local.test(target) || target === path) {
        return undefined;
      }
      files.set(target, readSource(target));
    }
    const graph = linkModules([path], (file) => files.get(file));
    return bindingLinks(new Map([[path, graph.get(path)]]));
  } catch {
    // Missing files, unresolved stars and unsupported dependency chains
    // retain only the original forwarding requests.
    return undefined;
  }
}
