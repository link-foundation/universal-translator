import { fileURLToPath } from 'node:url';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import collectionTargets from '../../data/collection-targets.json' with { type: 'json' };
import { linkedAppend } from '../../js/src/formal/c-array-growth.js';
import {
  bashLibrary,
  csharpIoPrefix,
  linkedIoNames,
  pathOperations,
} from '../../js/src/formal/io.js';
// These runners resolve the common-library module next to the executable
// source, independently of the working directory supplied by a contract.
export const adjacentLibraryModules = new Set([
  'bash',
  'matlab',
  'zig',
  'javascript',
  'typescript',
  'python',
  'ruby',
  'rust',
  'lua',
  'php',
  'cpp',
  'c',
  'objc',
  'nim',
  'dart',
  'julia',
  'r',
  'rocq',
  'perl',
  'groovy',
]);

const javaCall = new RegExp(
  `\\bCommonLibrary\\.(?:thread(?:Start|Join(?:Wide)?)|tcp(?:Listen|Connect|Accept|LocalPort|Send|Receive|Close)|processArguments|setProcessArguments|readCharacter|readLine|readFileLines|appendFile|appendValue|readWideFileBytes|(?:read|write)File(?:Bytes)?|${[...pathOperations.keys()].join('|')})\\s*\\(`,
  'u'
);
function linkedCalls(id) {
  const names = [
    ...linkedIoNames(id),
    ...(collectionTargets[id]?.linked === 'ut'
      ? ['utMapCreate', 'utStackCreate', 'utQueueCreate']
      : []),
    ...(linkedAppend.has(id) ? [linkedAppend.get(id)] : []),
  ].map((name) => name.replaceAll('.', '\\.'));
  return new RegExp(
    `\\b(?:${names.join('|')})\\s*\\(`,
    id === 'vb' ? 'iu' : 'u'
  );
}

const packageCalls = new Map(
  ['go', 'kotlin', 'swift'].map((id) => {
    const call = linkedCalls(id);
    const keyword = id === 'kotlin' ? 'fun' : 'func';
    return [
      id,
      {
        call,
        declaration: new RegExp(`\\b${keyword}\\s+${call.source}`, 'u'),
      },
    ];
  })
);
const qualifiedCalls = new Map(
  ['vb', 'scala'].map((id) => [id, linkedCalls(id)])
);

function usesLinkedIo(base, source) {
  const patterns = packageCalls.get(base);
  if (patterns) {
    return patterns.call.test(source) && !patterns.declaration.test(source);
  }
  return qualifiedCalls.get(base)?.test(source) ?? false;
}

const libraryImports = {
  objc: /^\s*#(?:import|include)\s+"(?:CommonLibrary|common_library)\.h"/mu,
  ada: /^\s*with\s+Common_Library\b/imu,
  fortran: /^\s*use\s+common_library\b/imu,
  pascal: /^\s*uses\s+[^;]*\bCommonLibrary\b/imu,
  lean: /^import CommonLibrary$/mu,
  d: /^\s*import\s+common_library\s*;/mu,
};

export function usesContractLibrary(base, source) {
  const usesCsharpLibrary =
    base === 'csharp' && source.includes(csharpIoPrefix);
  return (
    usesLinkedIo(base, source) ||
    (collectionTargets[base]?.linked === 'CommonLibrary.' &&
      /\bCommonLibrary\.(?:Map|Stack|Queue)Create\s*\(/iu.test(source)) ||
    libraryImports[base]?.test(source) ||
    (base === 'bash' && source.includes(bashLibrary)) ||
    usesCsharpLibrary ||
    (base === 'java' &&
      javaCall.test(source) &&
      !/\b(?:class|interface|enum|record)\s+CommonLibrary\b/u.test(source))
  );
}

// The common library implementation of each language.
export const libraryFiles = {
  javascript: [
    'common-library.mjs',
    'common-library.cjs',
    'system.cjs',
    'system-legacy.cjs',
  ],
  typescript: [
    'common-library.ts',
    'common-library.mjs',
    'common-library.d.mts',
    'system.cjs',
    'system-legacy.cjs',
  ],
  python: 'common_library.py',
  ruby: 'common_library.rb',
  lua: 'common_library.lua',
  php: 'common_library.php',
  c: ['common_library.h', 'common_library_system.h'],
  cpp: ['common_library.hpp', 'common_library_system.h'],
  csharp: 'CommonLibrary.cs',
  java: 'CommonLibrary.java',
  go: 'common_library.go',
  rust: 'common_library.rs',
  kotlin: 'CommonLibrary.kt',
  swift: 'CommonLibrary.swift',
  'swift@1': 'CommonLibrarySwift1.swift',
  perl: 'common_library.pl',
  dart: 'common_library.dart',
  scala: 'CommonLibrary.scala',
  julia: 'common_library.jl',
  r: 'common_library.R',
  groovy: 'CommonLibrary.groovy',
  objc: ['CommonLibrary.h', 'common_library.h', 'common_library_system.h'],
  nim: 'common_library.nim',
  d: 'common_library.d',
  pascal: 'CommonLibrary.pas',
  fortran: 'common_library.f90',
  // A package specification and its body.
  ada: ['common_library.ads', 'common_library.adb'],
  vb: 'CommonLibrary.vb',
  bash: 'common_library.sh',
  matlab: 'common_library.m',
  zig: 'common_library.zig',
  lean: 'CommonLibrary.lean',
  rocq: ['common_library.v', 'common_library_io.v', 'rocq_host_io.ml'],
  gml: 'common_library.gml',
};

export const libraryFolder = fileURLToPath(
  new URL('../../common-library', import.meta.url)
);

export function copyLibraries(directory, target) {
  return [libraryFiles[target]]
    .flat()
    .filter(Boolean)
    .map((name) => {
      const copy = join(directory, name);
      copyFileSync(join(libraryFolder, name), copy);
      return copy;
    });
}
