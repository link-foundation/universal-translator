import systemTargets from '../../../data/system-targets.json' with { type: 'json' };
import { ioOperations, systemRustTypes } from '../meta/io.js';
import { readTruthBinding } from '../meta/truth.js';
import { functionSignature } from '../meta/callables.js';
import { commonLibraryMember } from '../meta/ontology.js';
import { node, rewrite, walk } from '../meta/tree.js';
import {
  supportsRuntimeOperation,
  writeRuntimeOperation,
} from './runtime-operations.js';
import { machineTargetIds } from './machine-targets.js';
import { spellName } from './names.js';
import { splitVersion } from './versions.js';

const targets = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'rust',
  'go',
  'lean',
  'rocq',
  ...machineTargetIds,
]);
const linkedArguments = new Map([
  ['pascal', 'CommonLibrary.ProcessArguments'],
  ['swift', 'utProcessArguments'],
  ['kotlin', 'utProcessArguments'],
  ['scala', 'CommonLibrary.processArguments'],
  ['groovy', 'CommonLibrary.processArguments'],
  ['vb', 'CommonLibrary.ProcessArguments'],
  [
    'csharp',
    'global::UniversalTranslator.CommonLibrary.CommandLine.ProcessArguments',
  ],
]);
const argumentTargets = new Set([
  'bash',
  'matlab',
  'fortran',
  ...linkedArguments.keys(),
  'r',
  'lua',
  'ada',
  'd',
  'nim',
  'julia',
  'dart',
  'zig',
  ...targets,
  'objc',
  'c',
  'cpp',
  'java',
  'php',
  'perl',
]);
const operationsByName = new Map(
  [...ioOperations].map(([kind, spec]) => [spec.name, { ...spec, kind }])
);

const systemNames = (style) =>
  [...operationsByName.values()]
    .filter(({ kind }) => /^(Thread|Tcp)/u.test(kind))
    .map(({ name }) => spellName(name, style));
const systemSnake = systemNames('snake');
const systemCamel = systemNames('camel');
const paths = [...operationsByName.values()].filter((spec) => spec.filesystem);
export const pathOperations = new Map(
  paths.map((spec) => [spellName(spec.name, 'camel'), spec])
);
export const pathFunctions = paths.map((spec) => spellName(spec.name, 'snake'));

export function supportsIo(target) {
  const { id, version } = splitVersion(target);
  return (id === 'lua' || targets.has(id)) && version !== 'es5';
}

export const csharpIoPrefix = 'global::UniversalTranslator.CommonLibrary.';
export const csharpFileBytesPrefix = `${csharpIoPrefix}FileBytes.`;
export const csharpInputPrefix = `${csharpIoPrefix}StandardInput.`;

function linkedName(kind, id) {
  if (id === 'csharp') {
    if (/^(Thread|Tcp)/u.test(kind)) {
      return `${csharpIoPrefix}Network.${kind}`;
    }
    if (kind === 'ReadLine' || kind === 'ReadCharacter') {
      return csharpInputPrefix + kind;
    }
    if (kind === 'ReadFileBytes' || kind === 'WriteFileBytes') {
      return csharpFileBytesPrefix + kind;
    }
    const group = ioOperations.get(kind).filesystem ? 'FileSystem' : 'FileText';
    return `${csharpIoPrefix}${group}.${kind}`;
  }
  if (qualifiedIo.has(id)) {
    return `CommonLibrary.${
      id === 'vb' ? kind : spellName(ioOperations.get(kind).name, 'camel')
    }`;
  }
  return `ut${kind}`;
}

const packageIo = new Set(['go', 'kotlin', 'swift']);
const prefixedIo = new Set([...packageIo, 'php', 'nim']);

function shadowsBuiltin(id, kind, operation) {
  return (
    (id === 'nim' && ['ReadFile', 'WriteFile'].includes(kind)) ||
    (id === 'php' &&
      (operation?.filesystem || ['ReadFile', 'ReadLine'].includes(kind)))
  );
}
const qualifiedIo = new Set(['vb', 'scala', 'groovy']);

export function hasLinkedIo(id) {
  return packageIo.has(id) || qualifiedIo.has(id);
}

function supportsLinkedIo(target) {
  const { id } = splitVersion(target);
  return hasLinkedIo(id) || id === 'perl';
}

function supportsStreams(id) {
  return id === 'csharp' || hasLinkedIo(id);
}

// Use one operation registry for the writer, reader and native runner.
export function linkedIoName(kind, id) {
  if (kind === 'ProcessArguments') {
    return linkedArguments.get(id);
  }
  const operation = ioOperations.get(kind);
  if (
    /^(Tcp|Thread)/u.test(kind) &&
    supportsStreams(id) &&
    supportsSystemLibrary(id)
  ) {
    return linkedName(kind, id);
  }
  if ((operation?.stream || operation?.filesystem) && supportsStreams(id)) {
    return linkedName(kind, id);
  }
  if (operation?.filesystem && id === 'pascal') {
    return `CommonLibrary.${kind}`;
  }
  if (shadowsBuiltin(id, kind, operation)) {
    return `ut${kind}`;
  }
}

export function linkedIoNames(id) {
  return [...ioOperations.keys(), 'ProcessArguments']
    .map((kind) => linkedIoName(kind, id))
    .filter(Boolean);
}

export const goLinkedIo = new Set(linkedIoNames('go'));

export function supportsCharacterInput(target) {
  const { id } = splitVersion(target);
  return (
    supportsRuntimeOperation('ReadCharacter', target) ||
    id === 'sql' ||
    supportsStreams(id) ||
    [
      ...machineTargetIds,
      'bash',
      'lean',
      'matlab',
      'r',
      'lua',
      'fortran',
      'ada',
      'd',
      'nim',
      'julia',
      'dart',
      'zig',
      'pascal',
      'javascript',
      'typescript',
      'python',
      'rust',
      'ruby',
      'objc',
      'c',
      'cpp',
      'java',
      'php',
      'perl',
    ].includes(id)
  );
}

export function supportsStandardInput(target) {
  return (
    supportsIo(target) ||
    supportsRuntimeOperation('ReadLine', target) ||
    target === 'javascript@es5' ||
    supportsLinkedIo(target) ||
    [
      'php',
      'bash',
      'matlab',
      'gml',
      'zig',
      'c',
      'objc',
      'cpp',
      'csharp',
      'java',
      'nim',
      'd',
      'dart',
      'julia',
      'fortran',
      'pascal',
      'ada',
      'r',
    ].includes(splitVersion(target).id)
  );
}

export function supportsTextFiles(target) {
  const { id } = splitVersion(target);
  return (
    supportsIo(target) ||
    supportsRuntimeOperation('ReadFile', target) ||
    ['bash', 'fortran', 'matlab', 'objc'].includes(id) ||
    target === 'javascript@es5' ||
    supportsStreams(id) ||
    [
      'ada',
      'pascal',
      'c',
      'cpp',
      'd',
      'nim',
      'julia',
      'dart',
      'zig',
      'php',
      'perl',
      'java',
      'r',
    ].includes(id)
  );
}

export function supportsFileAppend(target) {
  const { id } = splitVersion(target);
  return id === 'fortran' || supportsStreams(id) || supportsFilesystem(target);
}

export function supportsFilesystem(target) {
  const { id } = splitVersion(target);
  return (
    machineTargetIds.includes(id) ||
    supportsStreams(id) ||
    [
      'agda',
      'bash',
      'rattle',
      'blood',
      'kova',
      'lean',
      'elixir',
      'crystal',
      'rocq',
      'matlab',
      'gml',
      'r',
      'lua',
      'ada',
      'd',
      'nim',
      'julia',
      'dart',
      'zig',
      'fortran',
      'pascal',
      'javascript',
      'typescript',
      'python',
      'rust',
      'ruby',
      'objc',
      'c',
      'cpp',
      'php',
      'perl',
      'java',
    ].includes(id)
  );
}

export function supportsFileBytes(target) {
  const { id } = splitVersion(target);
  return (
    supportsLinkedIo(target) ||
    supportsRuntimeOperation('ReadFileBytes', target) ||
    [
      'javascript',
      'typescript',
      'python',
      'rust',
      'lua',
      'ruby',
      'java',
      'php',
      'bash',
      'matlab',
      'gml',
      'zig',
      'c',
      'objc',
      'cpp',
      'csharp',
      'nim',
      'd',
      'dart',
      'julia',
      'fortran',
      'pascal',
      'ada',
      'r',
      'lean',
      'rocq',
      ...machineTargetIds,
    ].includes(id)
  );
}

export function supportsProcessArguments(target) {
  return (
    argumentTargets.has(splitVersion(target).id) ||
    supportsRuntimeOperation('ProcessArguments', target)
  );
}

export function supportsSystemLibrary(target) {
  return Object.hasOwn(systemTargets, splitVersion(target).id);
}

export const libraryArguments = (id, includeProgram = false) =>
  linkedArguments.has(id) ||
  [
    'bash',
    'matlab',
    'fortran',
    'r',
    'lua',
    'typescript',
    'ruby',
    'lean',
    'c',
    'cpp',
    'd',
    'nim',
    'julia',
    'dart',
    'zig',
    'java',
    'php',
    'perl',
  ].includes(id) ||
  (!includeProgram && ['python', 'rust'].includes(id));

const rustBindings =
  /^use\s+common_library::(?:\{([^}]*)\}|([a-z][\w]*)\s*;?$)/u;
const bindings = {
  javascript:
    /^import\s*\{([^}]*)\}\s*from\s*['"][^'"]*\/common-library\.(?:mjs|ts)['"]/u,
  python: /^from\s+common_library\s+import\s+(.+)/u,
  rust: rustBindings,
  rattle: rustBindings,
};

export const bashLibrary = 'source "$(dirname "$0")/common_library.sh"';
export const matlabLibrary =
  "source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));";

function commonImport(id) {
  return {
    names: [
      'processArguments',
      ...(supportsSystemLibrary(id) ? systemCamel : []),
      ...[...operationsByName.values()]
        .filter((spec) => spec.stream || spec.filesystem)
        .map(
          (spec) => linkedIoName(spec.kind, id) ?? spellName(spec.name, 'camel')
        ),
    ],
    pattern: /^import common_library$/u,
  };
}

const byteIoNames = ['read_line', 'read_file_bytes', 'write_file_bytes'];
const textIoNames = [
  ...byteIoNames,
  'read_file',
  'read_file_lines',
  'write_file',
  'process_arguments',
];

const libraryBindings = {
  zig: {
    names: commonImport('zig')
      .names.filter((name) => name !== 'processArguments')
      .map((name) => `common_library.${name}`),
    pattern:
      /^const common_library = @ import [(] common_library[.]zig [)] ;$/u,
  },
  ada: {
    names: [
      ...systemNames('ada'),
      'Read_File_Bytes',
      'Write_File_Bytes',
      'Common_Library.Read_File',
      'Common_Library.Read_File_Lines',
      'Common_Library.Write_File',
      'Common_Library.Append_File',
      ...paths.map(({ name }) => `Common_Library.${spellName(name, 'ada')}`),
    ],
    pattern: /^with common_library$/iu,
  },
  c: {
    names: [
      'read_file',
      'read_file_lines',
      'write_file',
      'append_file',
      ...pathFunctions,
      'read_character',
      'read_line',
      'read_file_bytes',
      'write_file_bytes',
    ],
    pattern: /^#\s*include\s+"common_library\.h"$/u,
  },
  objc: {
    names: [
      ...paths.map(({ name }) => spellName(name, 'camel')),
      'readCharacter',
      'appendFile',
      'readLine',
      'readFileBytes',
      'writeFileBytes',
      'readFile',
      'readFileLines',
      'writeFile',
    ],
    pattern: /^#\s*import\s+"CommonLibrary\.h"$/u,
  },
  fortran: {
    names: [
      ...pathFunctions,
      ...textIoNames,
      'read_character',
      'append_file',
      ...systemSnake,
    ],
    pattern: /^use common_library$/iu,
  },
  pascal: {
    names: [
      ...systemNames('pascal'),
      'ReadCharacter',
      'ReadLine',
      'ReadFile',
      'ReadFileLines',
      'WriteFile',
      'AppendFile',
      'CommonLibrary.ProcessArguments',
      ...paths.map(({ kind }) => `CommonLibrary.${kind}`),
      'ReadFileBytes',
      'WriteFileBytes',
    ],
    pattern: /^uses CommonLibrary$/iu,
  },
  perl: {
    names: [
      ...systemSnake,
      'process_arguments',
      'read_file',
      'read_file_lines',
      'write_file',
      'append_file',
      ...pathFunctions,
      'read_character',
      'read_line',
      'read_file_bytes',
      'write_file_bytes',
    ],
    pattern: /^require\s+["'](?:\.\/)?common_library\.pl["'];?$/u,
  },
  php: {
    names: [
      ...systemCamel,
      'processArguments',
      'readFileBytes',
      'writeFileBytes',
      'readCharacter',
      'utReadLine',
      'utReadFile',
      'readFileLines',
      'writeFile',
      'appendFile',
      ...paths.map(({ kind }) => `ut${kind}`),
    ],
    pattern:
      /^require_once\s+(?:__DIR__\s*\.\s*['"]\/common_library\.php['"]|['"]common_library\.php['"]);?$/u,
  },
  cpp: {
    names: [
      'read_file',
      'read_file_lines',
      'write_file',
      'append_file',
      ...pathFunctions,
      'read_wide_file_bytes',
      'read_file_bytes',
      'write_file_bytes',
      'read_character',
      'read_line',
    ],
    pattern: /^#\s*include\s+"common_library\.hpp"$/u,
  },
  nim: commonImport('nim'),
  d: commonImport('d'),
  dart: {
    names: commonImport('dart').names,
    pattern: /^import "common_library\.dart"$/u,
  },
};

function importsOperation(program, language, callee) {
  if (language === 'matlab') {
    return program.imports.includes(matlabLibrary) && isIoFunction(callee);
  }
  if (language === 'bash') {
    return (
      program.imports.includes(bashLibrary) &&
      (callee === 'read_character' ||
        callee === 'append_file' ||
        pathFunctions.includes(callee) ||
        textIoNames.includes(callee) ||
        systemSnake.includes(callee))
    );
  }
  const binding = libraryBindings[language];
  return program.imports.some((line) => {
    if (binding) {
      return binding.names.includes(callee) && binding.pattern.test(line);
    }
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
    const members = match?.[1] ?? match?.[2];
    return members?.split(',').some((item) => item.trim() === callee);
  });
}

function importedOperation(program, id, callee, callLoadedLibrary, kind) {
  if (['c', 'cpp', 'objc'].includes(id) && /^(Tcp|Thread)/u.test(kind)) {
    return (
      program.imports.includes(
        id === 'objc'
          ? '#import "common_library_system.h"'
          : '#include "common_library_system.h"'
      ) &&
      callee ===
        spellName(
          ioOperations.get(kind).name,
          id === 'objc' ? 'camel' : 'snake'
        )
    );
  }
  if (callLoadedLibrary) {
    return loadedOperation(id, callee);
  }
  if (supportsStreams(id)) {
    return (
      (!qualifiedIo.has(id) ||
        !program.imports.some((line) => /\bCommonLibrary\b/u.test(line))) &&
      callee === linkedIoName(kind, id)
    );
  }
  return importsOperation(program, id, callee);
}

function matchesEntry(item, setup, singleVector) {
  const statement = item.body?.statements[0];
  if (statement?.kind !== 'Evaluate') {
    return false;
  }
  const first = statement.expression;
  const [arg, vector] = item.parameters;
  const zig = setup === 'common_library.setProcessArguments';
  return (
    first.callee === setup &&
    first.arguments.length === item.parameters.length &&
    (singleVector || zig
      ? item.parameters.length === 1 &&
        (zig
          ? arg.type?.replaceAll(' ', '') === 'source:std.process.Init'
          : arg.type === 'array<text>')
      : item.parameters.length === 2 &&
        arg.type === 'integer' &&
        vector.type?.replaceAll(' ', '') === 'source:char**') &&
    first.arguments.every(
      (value, i) =>
        value.kind === 'Name' && value.name === item.parameters[i].name
    )
  );
}

function matchesScriptEntry(entry, setup) {
  return (
    entry?.kind === 'Evaluate' &&
    entry.expression?.callee === setup &&
    entry.expression.arguments.length === 2 &&
    entry.expression.arguments.every(
      (value, i) => value.kind === 'Name' && value.name === ['this', 'args'][i]
    )
  );
}

function shadowsLauncher(item) {
  if (item.kind === 'Import') {
    return /\b(?:CommonLibrary|utSetProcessArguments|utProcessArguments)\b|\.\*$/u.test(
      item.text
    );
  }
  return (
    item.kind !== 'Name' &&
    (item.name === 'CommonLibrary' ||
      item.variable === 'CommonLibrary' ||
      item.parameters?.some((parameter) => parameter.name === 'CommonLibrary'))
  );
}

const registeredJvmArguments = new Set(['kotlin', 'scala', 'groovy']);

function argumentHelpers(id, jvm) {
  if (id === 'zig') {
    return [
      'common_library.setProcessArguments',
      'common_library.processArguments',
    ];
  }
  if (id === 'dart') {
    return ['utSetProcessArguments', 'processArguments'];
  }
  if (id === 'kotlin') {
    return ['utSetProcessArguments', linkedArguments.get(id)];
  }
  return jvm
    ? ['CommonLibrary.setProcessArguments', 'CommonLibrary.processArguments']
    : ['ut_set_process_arguments', 'process_arguments'];
}

// These hosts only expose argv in main. Only erase the registration if
// the linked implementation receives the actual entry parameters in order.
export function raiseArgumentCalls(source, id) {
  const jvm = id === 'java' || registeredJvmArguments.has(id);
  const [setup, read] = argumentHelpers(id, jvm);
  if (
    !jvm &&
    !source.items.some(
      (item) =>
        item.kind === 'Import' && libraryBindings[id].pattern.test(item.text)
    )
  ) {
    return source;
  }
  // Groovy scripts receive an implicit args binding before their first statement.
  const script = id === 'groovy';
  const first = script
    ? source.items.findIndex(
        (item) =>
          !['Function', 'Import', 'Class', 'Comment', 'Blank'].includes(
            item.kind
          )
      )
    : -1;
  let entries = script ? 1 : 0;
  let valid = script && matchesScriptEntry(source.items[first], setup);
  let shadowed = false;
  let registrations = 0;
  let reads = 0;
  walk(source.items, (item) => {
    shadowed ||= jvm && shadowsLauncher(item);
    if (item.kind === 'Call') {
      if (item.callee === setup) {
        registrations++;
      }
      if (
        item.callee === read &&
        item.arguments.length === 1 &&
        item.arguments[0].kind === 'Boolean'
      ) {
        reads++;
      }
    }
    if (item.kind !== 'Function') {
      return;
    }
    shadowed ||= [setup, read].includes(item.name);
    if (item.name !== 'main') {
      return;
    }
    entries++;
    valid = matchesEntry(item, setup, jvm || id === 'dart');
  });
  if (entries !== 1 || !valid || shadowed || registrations !== 1 || !reads) {
    return source;
  }
  const body = script
    ? source.items.filter((_, index) => index !== first)
    : source.items;
  const items = rewrite(body, (item) => {
    if (item.kind === 'Function' && item.name === 'main') {
      return {
        ...item,
        body: { ...item.body, statements: item.body.statements.slice(1) },
      };
    }
    if (
      item.kind === 'Call' &&
      item.callee === read &&
      item.arguments.length === 1 &&
      item.arguments[0].kind === 'Boolean'
    ) {
      return node('ProcessArguments', {
        includeProgram: item.arguments[0].value,
      });
    }
    return item;
  });
  return { ...source, items };
}

export function isIoFunction(name) {
  return (
    systemSnake.includes(name) ||
    pathFunctions.includes(name) ||
    /^(read_character|process_arguments|read_line|read_file|read_file_lines|write_file|append_file|read_file_bytes|write_file_bytes)$/u.test(
      name
    )
  );
}

function loadedOperation(id, callee) {
  if (id === 'javascript') {
    return (
      (callee.startsWith('utCommon.') &&
        (pathOperations.has(callee.slice('utCommon.'.length)) ||
          systemCamel.includes(callee.slice('utCommon.'.length)))) ||
      /^utCommon\.(?:readCharacter|readLine|readFile|readFileLines|writeFile|appendFile|readFileBytes|writeFileBytes)$/u.test(
        callee
      )
    );
  }
  if (id === 'lua') {
    return (
      callee.startsWith('common_library.') &&
      isIoFunction(callee.slice('common_library.'.length))
    );
  }
  if (id === 'r' || id === 'julia') {
    return isIoFunction(callee);
  }
  return false;
}

function recognizeBuffer(current, program, id) {
  if (
    !['c', 'objc'].includes(id) ||
    !program.imports.some(
      (line) =>
        libraryBindings[id].pattern.test(line) ||
        (id === 'objc' && line === '#import "common_library.h"')
    )
  ) {
    return undefined;
  }
  const { callee, arguments: values } = current;
  if (callee === 'ut_file_length' && values.length === 1) {
    return node('Length', { array: values[0] });
  }
  if (callee === 'ut_empty_bytes' && !values.length) {
    return node('ArrayLiteral', { elements: [] });
  }
  if (
    callee === 'ut_write_array' &&
    values.length === 2 &&
    ['Name', 'ArrayLiteral'].includes(values[1].kind)
  ) {
    return node('WriteFileBytes', { arguments: values, sourceMember: callee });
  }
  return undefined;
}

function ioName(id, current, operation) {
  // The prefix also avoids PHP's case-insensitive readline built-in.
  if (prefixedIo.has(id)) {
    operation = operation.replace(/^ut-/u, '');
  }
  if (id === 'cpp' && current.callee === 'read_wide_file_bytes') {
    operation = 'read-file-bytes';
  }
  return operation;
}

// JVM, Dart and Zig launchers above require verified registration before a read.
function directArguments(id) {
  return (
    id !== 'dart' &&
    id !== 'zig' &&
    !registeredJvmArguments.has(id) &&
    (libraryArguments(id) || id === 'rocq')
  );
}

export function recognizeIo(
  current,
  program,
  language,
  operation,
  callLoadedLibrary
) {
  const { id } = splitVersion(language ?? '');
  const values = current.arguments;
  const buffer = recognizeBuffer(current, program, id);
  if (buffer) {
    return buffer;
  }
  operation = ioName(id, current, operation);
  const spec = operationsByName.get(operation);
  const argumentsCall =
    directArguments(id) && operation === 'process-arguments';
  if (
    (!spec && !argumentsCall) ||
    !commonLibraryMember(operation) ||
    !importedOperation(
      program,
      id,
      current.callee,
      callLoadedLibrary,
      argumentsCall ? 'ProcessArguments' : spec?.kind
    )
  ) {
    return undefined;
  }
  if (spec?.parameters.length === values.length) {
    const args = ioArguments(id, spec.kind, values);
    return node(spec.kind, { arguments: args, sourceMember: current.callee });
  }
  if (argumentsCall && values.length === 1) {
    return processArgumentFlag(values[0], id, current.callee);
  }
  return undefined;
}

function ioArguments(id, kind, values) {
  const worker =
    ['php', 'bash'].includes(id) &&
    kind === 'ThreadStart' &&
    values[0]?.kind === 'Text';
  return worker
    ? [node('FunctionReference', { name: values[0].value })]
    : values;
}

function processArgumentFlag(argument, id, sourceMember) {
  // Common-library recognition precedes the general truth-value pass.
  const value = id === 'perl' ? readTruthBinding(argument) : argument;
  if (value.kind === 'Boolean') {
    return node('ProcessArguments', {
      includeProgram: value.value,
      sourceMember,
    });
  }
  if (
    ['perl', 'bash'].includes(id) &&
    value.kind === 'Number' &&
    [0, 1].includes(value.value)
  ) {
    return node('ProcessArguments', {
      includeProgram: value.value === 1,
      sourceMember,
    });
  }
  return undefined;
}

function writeWorker(emitter, value) {
  const signature = functionSignature(value.type);
  if (
    value.kind !== 'FunctionReference' ||
    signature?.parameters.length !== 0 ||
    signature.result !== 'integer'
  ) {
    throw new Error(
      'thread-start requires a named zero-argument integer function'
    );
  }
  if (emitter.id === 'java') {
    const result = emitter.type('integer');
    const worker = result === 'long' ? 'UtWideWorker' : 'UtWorker';
    return `new ${worker}() { public ${result} invoke() { return Main.${value.name}(); } }`;
  }
  return emitter.id === 'rust' ? value.name : emitter.expression(value);
}

export function writeIo(emitter, expression) {
  if (emitter.runtimeOperations?.has(expression.kind)) {
    return writeRuntimeOperation(emitter, expression);
  }
  const spec = ioOperations.get(expression.kind);
  if (
    !expression.callee ||
    expression.arguments?.length !== spec.parameters.length
  ) {
    throw new Error(`Invalid or unsupported ${spec.name} expression`);
  }
  if (emitter.syntax.id === 'gml') {
    return writeRuntimeOperation(emitter, expression);
  }
  if (expression.heapWriter) {
    const [path, array] = expression.arguments;
    return `${expression.heapWriter}(${emitter.expression(path)}, ${emitter.expression(array)})`;
  }
  if (expression.localArray && expression.kind === 'WriteFileBytes') {
    const [path, array] = expression.arguments;
    return `ut_write_array(${emitter.expression(path)}, (${emitter.callArgument(array)}))`;
  }
  const values = expression.arguments.map((value, index) => {
    if (expression.kind === 'ThreadStart') {
      return writeWorker(emitter, value);
    }
    if (
      emitter.id === 'zig' &&
      index === 1 &&
      expression.kind === 'WriteFileBytes'
    ) {
      return emitter.callArgument(value);
    }
    const written = emitter.expression(value, 9);
    return emitter.id === 'rust' &&
      value.kind !== 'Text' &&
      (spec.borrows?.includes(index) ?? true)
      ? `&${written}`
      : written;
  });
  return `${ioCallee(emitter.syntax, expression)}(${values.join(', ')})`;
}

function ioCallee(syntax, expression) {
  if (
    expression.kind === 'ThreadJoin' &&
    syntax.id === 'java' &&
    syntax.types.integer === 'long'
  ) {
    return 'CommonLibrary.threadJoinWide';
  }
  if (expression.kind === 'ReadFileBytes') {
    if (syntax.id === 'java' && syntax.types.integer === 'long') {
      return 'CommonLibrary.readWideFileBytes';
    }
    if (syntax.id === 'cpp' && syntax.types.integer === 'std::int64_t') {
      return 'read_wide_file_bytes';
    }
  }
  return expression.callee;
}

const isSocket = ({ type }) => type === 'tcp-listener' || type === 'tcp-stream';

function borrowedArguments(expression, functions) {
  return expression.kind === 'Call'
    ? functions.get(expression.callee)
    : ioOperations.get(expression.kind)?.borrows;
}

// Keep a socket in the caller when a helper only borrows it. A parameter
// returned, stored or consumed by a helper remains an owned Rust value.
function socketBorrows(functions) {
  const borrows = new Map(
    functions.map((item) => [
      item.name,
      item.parameters.flatMap((parameter, index) =>
        isSocket(parameter) ? [index] : []
      ),
    ])
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of functions) {
      const positions = borrows.get(item.name);
      if (positions.length === 0) {
        continue;
      }
      const uses = new Map();
      const count = (identifier, difference) =>
        uses.set(identifier, (uses.get(identifier) ?? 0) + difference);
      walk(item.body, (expression) => {
        if (expression.kind === 'Name') {
          count(expression.name, 1);
        }
        for (const index of borrowedArguments(expression, borrows) ?? []) {
          const argument = expression.arguments[index];
          if (argument?.kind === 'Name') {
            count(argument.name, -1);
          }
        }
      });
      const kept = positions.filter(
        (index) => !uses.get(item.parameters[index].name)
      );
      changed ||= kept.length !== positions.length;
      borrows.set(item.name, kept);
    }
  }
  return borrows;
}

export function lowerSocketParameters(program, { to }) {
  if (!['rust', 'rattle'].includes(splitVersion(to).id)) {
    return program;
  }
  const functions = program.functions.filter(({ kind }) => kind === 'Function');
  if (!functions.some(({ parameters }) => parameters.some(isSocket))) {
    return program;
  }
  const borrows = socketBorrows(functions);
  return rewrite(program, (item) => {
    if (item.kind === 'Function' && borrows.get(item.name)?.length) {
      return {
        ...item,
        parameters: item.parameters.map((parameter, index) =>
          borrows.get(item.name).includes(index)
            ? {
                ...parameter,
                type: `source:&${systemRustTypes.get(parameter.type)}`,
              }
            : parameter
        ),
      };
    }
    if (item.kind === 'Call' && borrows.get(item.callee)?.length) {
      return {
        ...item,
        arguments: item.arguments.map((argument, index) =>
          borrows.get(item.callee).includes(index)
            ? node('RustBorrow', { operand: argument })
            : argument
        ),
      };
    }
    return item;
  });
}
