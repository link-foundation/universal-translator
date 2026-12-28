// Apply the upstream checker independently to each complete document.
import { relative, sep } from 'node:path';
import { checkDocument } from '../vendor/links-notation/CheckDocument.js';

const rules = {
  'duplicate-definition': 'error',
  'prefer-indentation': 'error',
  'numeric-id': 'error',
  'percent-encoding': 'error',
  'base64-encoding': 'error',
  'hex-encoding': 'error',
  'encoded-text': 'error',
};

export function checkLinkDocument(path, source) {
  const file = relative(process.cwd(), path).split(sep).join('/');
  const policy = { ...rules };
  // The grammar codec consumes percent-encoded UTF-8 bytes. A quoted space
  // is invalid there. The NASM Tree-sitter sources contain a literal %00.
  if (source.startsWith('grammar-document:')) {
    policy['percent-encoding'] = 'ignored';
  }
  // Preserve historical exports, including their original GitHub node IDs.
  if (file.startsWith('docs/case-studies/')) {
    policy['base64-encoding'] = 'ignored';
    policy['prefer-indentation'] = 'ignored';
  }
  // A scalar lexicon can append token rules to a grammar-document in
  // another file. Only character terminals consume these byte escapes.
  const lines =
    file.startsWith('data/grammars/scalar/') &&
    /^ {2}rule \w+ token/u.test(source)
      ? source.split('\n')
      : [];
  return checkDocument(source, { rules: policy }).filter(
    ({ rule, id, start }) =>
      !(
        rule === 'percent-encoding' &&
        /^\s*char %[0-9A-F]{2}$/u.test(lines[start.line - 1] ?? '')
      ) &&
      !(
        rule === 'percent-encoding' &&
        id === '%00' &&
        /^data\/grammars\/nasm\/(grammar|node-types)\.lino$/u.test(file)
      )
  );
}
