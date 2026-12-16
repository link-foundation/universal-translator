import {
  csharpFileBytesPrefix,
  csharpInputPrefix,
} from '../../js/src/formal/io.js';
// These runners resolve the common-library module next to the executable
// source, independently of the working directory supplied by a contract.
export const adjacentLibraryModules = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'rust',
  'lua',
  'php',
  'cpp',
  'nim',
  'dart',
  'julia',
  'r',
  'rocq',
  'perl',
  'groovy',
]);

function usesLinkedIo(base, source) {
  if (['go', 'swift', 'kotlin'].includes(base)) {
    return (
      /\but(?:ReadLine|ReadFileBytes|WriteFileBytes)\s*\(/u.test(source) &&
      !/\b(?:func|fun)\s+ut(?:ReadLine|ReadFileBytes|WriteFileBytes)\s*\(/u.test(
        source
      )
    );
  }
  return (
    ['vb', 'scala'].includes(base) &&
    /\bCommonLibrary\.(?:readLine|readFileBytes|writeFileBytes)\s*\(/iu.test(
      source
    )
  );
}

export function usesContractLibrary(base, source) {
  const importsDLibrary =
    base === 'd' && /^\s*import\s+common_library\s*;/mu.test(source);
  const usesCsharpLibrary =
    base === 'csharp' &&
    (source.includes(csharpFileBytesPrefix) ||
      source.includes(csharpInputPrefix));
  return (
    usesLinkedIo(base, source) ||
    (base === 'fortran' && /^\s*use\s+common_library\b/imu.test(source)) ||
    (base === 'pascal' &&
      /^\s*uses\s+[^;]*\bCommonLibrary\b/imu.test(source)) ||
    (base === 'lean' && /^import CommonLibrary$/mu.test(source)) ||
    importsDLibrary ||
    usesCsharpLibrary ||
    (base === 'java' &&
      /\bCommonLibrary\.(?:readLine|(?:read|write)FileBytes)\s*\(/u.test(
        source
      ) &&
      !/\b(?:class|interface|enum|record)\s+CommonLibrary\b/u.test(source))
  );
}
