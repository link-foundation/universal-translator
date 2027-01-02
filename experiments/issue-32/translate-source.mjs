import { unsupportedReason } from '../../js/src/meta/ontology.js';
import {
  isDeclaration,
  parseModule,
  sourceObligations,
} from './source-obligations.mjs';
import { translateTextModule } from '../issue-57-session/text-functions.mjs';
import { translateDeclarations } from '../issue-57-session/declaration-exports.mjs';
import { translateStaticModule } from './static-module.mjs';

const diagnostic = (error) =>
  error.message.trim().replaceAll('\n', '\\n').replaceAll('\r', '\\r');
const moduleLinks = new Map([
  ['ImportDeclaration', 'module-import'],
  ['ExportAllDeclaration', 'module-reexport'],
  ['ExportDefaultDeclaration', 'module-export'],
]);
const moduleCapabilities = new Set([
  'module-import',
  'module-export',
  'module-reexport',
  'module-meta',
]);

function fragment(source, item, translator) {
  const { start, end, loc, type } = item;
  const range = { line: loc.start.line, endLine: loc.end.line };
  const link = moduleLinks.get(type);
  if (link || item.source) {
    return {
      ...range,
      error: unsupportedReason(link ?? 'module-reexport', 'rust'),
    };
  }
  const exported = type === 'ExportNamedDeclaration';
  const error = exported && unsupportedReason('module-export', 'rust');
  if (exported && !item.declaration) {
    return { ...range, error };
  }
  try {
    const text = source.slice(exported ? item.declaration.start : start, end);
    const code = translator
      .translateFragment(text, 'javascript', 'rust')
      .trim();
    return code
      ? { ...range, code, error }
      : { ...range, error: 'The writer emitted no Rust for this item' };
  } catch (error) {
    return { ...range, error: diagnostic(error) };
  }
}

export function translateModule(source, file, translator) {
  return (
    translateStaticModule(file, translator) ??
    translateTextModule(source, 'javascript', file.program.loc.filename)?.output
  );
}

function attemptWholeFile(source, path, file, translator, language) {
  let code;
  let refusal;
  try {
    code = translator.translate(source, language, 'rust');
  } catch (error) {
    refusal = diagnostic(error);
  }
  let complete;
  try {
    complete =
      language === 'typescript'
        ? translateDeclarations(source, language, path)?.output
        : translateModule(source, file, translator);
  } catch (error) {
    refusal = diagnostic(error);
  }
  return { code, complete, refusal };
}

export function translateSource(source, path, translator) {
  const declaration = isDeclaration(path);
  const file = parseModule(source, path);
  const items = file.program.body.length;
  const { code, complete, refusal } = attemptWholeFile(
    source,
    path,
    file,
    translator,
    declaration ? 'typescript' : 'javascript'
  );
  if (complete) {
    return {
      path,
      // Signatures can be checked and compiled without supplying a body.
      status: declaration ? 'bindings' : 'module',
      code: complete,
      items,
      emitted: items,
      gaps: [],
      failures: [],
    };
  }
  const gaps = sourceObligations(file.program, declaration);
  const lostCapability = gaps.find(({ concept }) =>
    moduleCapabilities.has(concept)
  );
  if (code && !declaration && !lostCapability) {
    return {
      path,
      status: 'program',
      code,
      items,
      emitted: items,
      gaps,
      failures: [],
    };
  }
  const parts = declaration
    ? []
    : file.program.body.map((item) => fragment(source, item, translator));
  const output = parts.flatMap((part) => (part.code ? [part.code] : []));
  const failures = parts.flatMap(({ line, endLine, error }) =>
    error ? [{ line, endLine, reason: error }] : []
  );
  return {
    path,
    status: declaration
      ? 'declaration'
      : output.length
        ? 'fragments'
        : 'refused',
    code: output.length ? `${output.join('\n\n')}\n` : undefined,
    items,
    emitted: output.length,
    gaps,
    failures,
    refusal: refusal ?? lostCapability?.reason,
  };
}
