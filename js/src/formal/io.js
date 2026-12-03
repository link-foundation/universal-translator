import { ioOperations } from '../meta/io.js';
import { commonLibraryMember } from '../meta/ontology.js';
import { node } from '../meta/tree.js';
import { machineTargetIds } from './machine-targets.js';
import { splitVersion } from './versions.js';

const targets = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'rust',
  'lean',
  'rocq',
  ...machineTargetIds,
]);
const argumentTargets = new Set([...targets, 'objc']);
const operationsByName = new Map(
  [...ioOperations].map(([kind, spec]) => [spec.name, { ...spec, kind }])
);

export function supportsIo(target) {
  const { id, version } = splitVersion(target);
  return targets.has(id) && version !== 'es5' && version !== '2';
}

export function supportsProcessArguments(target) {
  return argumentTargets.has(splitVersion(target).id);
}

export const libraryArguments = (id, includeProgram = false) =>
  ['typescript', 'ruby', 'lean'].includes(id) ||
  (!includeProgram && ['python', 'rust'].includes(id));

const bindings = {
  javascript:
    /^import\s*\{([^}]*)\}\s*from\s*['"][^'"]*\/common-library\.(?:mjs|ts)['"]/u,
  python: /^from\s+common_library\s+import\s+(.+)/u,
  rust: /^use\s+common_library::\{([^}]*)\}/u,
};

function importsOperation(program, language, callee) {
  return program.imports.some((line) => {
    if (language === 'lean') {
      return (
        line === 'import CommonLibrary' && callee.startsWith('CommonLibrary.')
      );
    }
    if (language === 'rocq') {
      return line === 'Load common_library_io.' && callee.startsWith('HostIO.');
    }
    if (language === 'ruby') {
      return (
        /^require_relative\s+['"]common_library['"]/u.test(line) &&
        !callee.includes('.')
      );
    }
    const match =
      bindings[language === 'typescript' ? 'javascript' : language]?.exec(line);
    return match?.[1].split(',').some((item) => item.trim() === callee);
  });
}

export function recognizeIo(current, program, language, operation) {
  const values = current.arguments;
  const spec = operationsByName.get(operation);
  const argumentsCall =
    (libraryArguments(language) || language === 'rocq') &&
    operation === 'process-arguments';
  if (
    (!spec && !argumentsCall) ||
    !commonLibraryMember(operation) ||
    !importsOperation(program, language, current.callee)
  ) {
    return undefined;
  }
  if (spec?.parameters.length === values.length) {
    return node(spec.kind, { arguments: values, sourceMember: current.callee });
  }
  if (argumentsCall && values.length === 1 && values[0].kind === 'Boolean') {
    return node('ProcessArguments', {
      includeProgram: values[0].value,
      sourceMember: current.callee,
    });
  }
  return undefined;
}

export function writeIo(emitter, expression) {
  const spec = ioOperations.get(expression.kind);
  if (
    !expression.callee ||
    expression.arguments?.length !== spec.parameters.length
  ) {
    throw new Error(`Invalid or unsupported ${spec.name} expression`);
  }
  const values = expression.arguments.map((value) => {
    const written = emitter.expression(value, 9);
    return emitter.id === 'rust' && value.kind !== 'Text'
      ? `&${written}`
      : written;
  });
  return `${expression.callee}(${values.join(', ')})`;
}
