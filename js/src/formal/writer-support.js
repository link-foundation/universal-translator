import { defineSupportGroup, requireConceptSupport } from '../meta/ontology.js';
import {
  grammarLanguageIds,
  languageSyntax,
  queryLanguageIds,
} from './languages.js';
import {
  machineTargetIds,
  supportsMachineArrayParameters,
} from './machine-targets.js';
import { supportsRecords } from './record-model.js';
import { splitVersion } from './versions.js';

const baseId = (target) => splitVersion(target).id;

defineSupportGroup('writer-sql', (target) =>
  queryLanguageIds.includes(baseId(target))
);
defineSupportGroup('writer-without-query', (target) => {
  const id = baseId(target);
  return (
    (grammarLanguageIds.includes(id) || machineTargetIds.includes(id)) &&
    !['python', 'csharp', 'javascript', 'typescript'].includes(id)
  );
});
defineSupportGroup('writer-query-es5', ['javascript@es5']);
defineSupportGroup('writer-eager-query', (target) =>
  ['javascript', 'typescript'].includes(baseId(target))
);

const supportsNativeEntry = (target) => ['c', 'cpp'].includes(baseId(target));
defineSupportGroup(
  'writer-without-native-entry',
  (target) => !supportsNativeEntry(target)
);
defineSupportGroup('writer-c-entry', supportsNativeEntry);
defineSupportGroup('writer-machine', machineTargetIds);
defineSupportGroup(
  'writer-machine-without-array-parameters',
  machineTargetIds.filter((target) => !supportsMachineArrayParameters(target))
);
const usesCArrayParameters = (target) => ['c', 'objc'].includes(baseId(target));
defineSupportGroup(
  'writer-without-c-expressions',
  (target) => !['c', 'cpp', 'objc'].includes(baseId(target))
);
defineSupportGroup(
  'writer-without-cpp-expressions',
  (target) => baseId(target) !== 'cpp'
);
defineSupportGroup(
  'writer-without-integer-shifts',
  (target) => !['rust', 'rattle'].includes(baseId(target))
);
const templateTypePassthrough = [
  'cpp',
  'pascal',
  'fortran',
  'ada',
  'vb',
  'bash',
  'matlab',
  'zig',
  'lean',
  'rocq',
];
defineSupportGroup(
  'writer-without-cpp-template-types',
  (target) => !templateTypePassthrough.includes(baseId(target))
);

const supportsRecordDefinitions = (target) =>
  grammarLanguageIds.includes(baseId(target)) &&
  supportsRecords(languageSyntax(target));
defineSupportGroup(
  'writer-record',
  (target) => !supportsRecordDefinitions(target)
);
defineSupportGroup('writer-record-definition', (target) =>
  supportsRecordDefinitions(baseId(target))
);

// The low-level emitter is also called directly, including by fragment
// wrappers. Check the same declarations for program-wide writer limits.
export function requireProgramWriterSupport(program, target, syntax) {
  if (
    syntax.query ||
    usesCArrayParameters(target) ||
    program.definitions?.length ||
    program.mainParameters?.length
  ) {
    requireConceptSupport(program, target, { readBack: true });
  }
}
