import { isDeepStrictEqual } from 'node:util';
import { Buffer } from 'node:buffer';
import { effectOf } from '../../js/src/translation/equivalence.js';
import { sourceOrigin } from '../../js/src/translation/source-origins.js';
import {
  isDeclaration,
  parseModule,
  sourceObligations,
} from '../issue-32/source-obligations.mjs';
import { translateStaticModule } from '../issue-32/static-module.mjs';
import { directForwarding, forwardingRequests } from './forwarding-exports.mjs';
import { translateDeclarations } from './declaration-exports.mjs';
import { translateTextModule } from './text-functions.mjs';
import { reverseStaticModule } from './self-translation.mjs';

function requireOutput(source, output) {
  if (!output?.trim()) {
    throw new Error('Empty translation');
  }
  if (output.trim() === source.trim()) {
    throw new Error('Identity translation');
  }
}

function meaning(meta) {
  if (meta.imports?.length) {
    throw new Error('Unverified import bindings');
  }
  const effect = effectOf(meta);
  if (!effect.functions.length && !effect.main.statements.length) {
    throw new Error('Empty program');
  }
  return effect;
}

function auditStatic(row, source, file, translator) {
  const { from } = row;
  const forward = (js) =>
    translateStaticModule(parseModule(js, 'module.js'), translator);
  const reverse = (rs) => reverseStaticModule(rs, translator);
  const staticText =
    from === 'rust'
      ? reverse(source)
      : from === 'javascript'
        ? translateStaticModule(file, translator)
        : undefined;
  if (staticText !== undefined) {
    requireOutput(source, staticText);
    const returned =
      from === 'rust' ? forward(staticText) : reverse(staticText);
    requireOutput(staticText, returned);
    if (
      from === 'rust' ? returned !== source : forward(returned) !== staticText
    ) {
      throw new Error('Static module changed during round trip');
    }
    return { ...row, status: 'roundtrip', profile: 'static-text-array' };
  }

  return undefined;
}

function inventory(row, file) {
  if (!file) {
    return undefined;
  }
  try {
    row.obligations = sourceObligations(
      file.program,
      isDeclaration(row.path)
    ).map(({ concept, lines, reason }) => ({ concept, lines, reason }));
  } catch (error) {
    // Still exercise the engine when issue 32 has no category for a syntax node.
    row.inventoryError = error.message;
  }
  return forwardingRequests(file.program);
}

function direction(path) {
  const from = path.endsWith('.rs')
    ? 'rust'
    : isDeclaration(path)
      ? 'typescript'
      : 'javascript';
  const to = from === 'rust' ? 'javascript' : 'rust';
  return { path, from, to };
}

// Most reader diagnostics identify only a line. Match the concrete
// grammar's half-open UTF-8 ranges without counting a CRLF terminator.
function reportedLine(source, line) {
  if (!Number.isSafeInteger(line) || line < 1) {
    return undefined;
  }
  let start = 0;
  for (let number = 1; number < line; number++) {
    start = source.indexOf('\n', start) + 1;
    if (!start) {
      return undefined;
    }
  }
  let end = source.indexOf('\n', start);
  if (end < 0) {
    end = source.length;
  } else if (end > start && source[end - 1] === '\r') {
    end--;
  }
  return {
    line,
    unit: 'utf8',
    start: Buffer.byteLength(source.slice(0, start)),
    end: Buffer.byteLength(source.slice(0, end)),
  };
}

function auditModule(row, source) {
  const { from, path } = row;
  const module =
    from === 'typescript'
      ? translateDeclarations(source, from, path)
      : translateTextModule(source, from, path);
  if (!module) {
    return undefined;
  }
  requireOutput(source, module.output);
  return { ...row, status: 'roundtrip', profile: module.profile };
}

// With no independent Rust module AST, require the entire returned source
// to match as well as both effects. Keep layout mismatches distinguishable.
export function auditSource(path, source, translator) {
  const row = direction(path);
  const { from, to } = row;
  let stage = 'module';
  try {
    const file = from === 'rust' ? undefined : parseModule(source, path);
    const api = auditModule(row, source);
    if (api) {
      return api;
    }
    const result = auditStatic(row, source, file, translator);
    if (result) {
      return result;
    }
    const forwarding = inventory(row, file);
    if (forwarding) {
      return {
        ...row,
        status: 'blocked',
        stage: 'module',
        forwarding,
        bindings: directForwarding(path, source, file.program),
        reason:
          'Re-export requires verified dependency APIs, binding identity and module initialization',
      };
    }
    if (from === 'typescript') {
      return {
        ...row,
        status: 'blocked',
        stage: 'declaration',
        reason: 'Type declarations require an API mapping',
      };
    }
    stage = 'read-source';
    const original = translator.toMeta(source, from);
    const expected = meaning(original);
    const moduleGap = row.obligations?.find(({ concept }) =>
      concept.startsWith('module-')
    );
    if (moduleGap || row.inventoryError) {
      return {
        ...row,
        status: 'blocked',
        stage: 'module',
        reason: row.inventoryError ?? moduleGap.reason,
      };
    }
    stage = 'write-target';
    const target = translator.fromMeta(original, to, { from });
    requireOutput(source, target);
    stage = 'read-target';
    const translated = translator.toMeta(target, to);
    if (!isDeepStrictEqual(expected, meaning(translated))) {
      throw new Error('Target effect differs');
    }
    stage = 'write-return';
    const returned = translator.fromMeta(translated, from, { from: to });
    requireOutput(target, returned);
    stage = 'read-return';
    if (
      !isDeepStrictEqual(expected, meaning(translator.toMeta(returned, from)))
    ) {
      throw new Error('Returned effect differs');
    }
    if (source !== returned) {
      return {
        ...row,
        status: 'blocked',
        stage: 'source-fidelity',
        reason: 'Source bytes changed, possibly formatting',
      };
    }
    return { ...row, status: 'roundtrip', profile: 'program' };
  } catch (error) {
    return {
      ...row,
      ...(stage === 'read-source' ? diagnosticRange(source, error) : {}),
      status: 'blocked',
      stage,
      reason: error.message.slice(0, 320),
    };
  }
}

function diagnosticRange(source, error) {
  const ranges = { sourceLine: reportedLine(source, error.line) };
  const origin = sourceOrigin(error);
  if (origin?.source === source && origin.spans.length === 1) {
    const [[start, end]] = origin.spans;
    ranges.sourceToken = { unit: 'utf8', start, end };
  }
  return ranges;
}
