/**
 * Example module entry point
 * Replace this with your actual implementation
 */

/**
 * Example function that adds two numbers
 * @param {number} a - First number
 * @param {number} b - Second number
 * @returns {number} Sum of a and b
 */
export const add = (a, b) => a + b;

/**
 * Example function that multiplies two numbers
 * @param {number} a - First number
 * @param {number} b - Second number
 * @returns {number} Product of a and b
 */
export const multiply = (a, b) => a * b;

/**
 * Example async function
 * @param {number} ms - Milliseconds to wait
 * @returns {Promise<void>}
 */
export const delay = (ms) =>
  new Promise((resolve) => globalThis.setTimeout(resolve, ms));

export {
  createGrammarTranslator as createTranslator,
  detectLanguage,
  parseFragment,
  parsePartial,
  translate,
  translateCandidates,
  translateFragment,
  translatePartial,
} from './translator.js';
export { fragmentKinds } from './translation/fragments.js';
export { reconstructConcrete } from './translation/concrete-syntax.js';
export * as grammarEngine from './grammar/engine.js';
export {
  createGrammarRoundTrip,
  createGrammarWorkspace,
  roundTripGrammars,
} from './grammar/workspace.js';
export { decorateStages, stageNames } from './translation/decorators.js';
export {
  grammarLanguageIds,
  scalarLanguageIds,
  queryLanguageIds,
  languages,
} from './formal/languages.js';
export { machineTargetIds, machineTargets } from './formal/machine.js';
export {
  commonLibraryAccess,
  commonLibraryOperations,
  recognizeCommonLibrary,
  spellCommonLibrary,
  useCommonLibrary,
} from './formal/common-library.js';
export { lowerProgram } from './formal/lowering.js';
export { liftProgram } from './formal/lifting.js';
export { materializeMeta } from './meta/source-layout.js';
export { formatMeta } from './meta/notation.js';
export {
  fieldSort,
  fieldsOf,
  ontology,
  requireConceptSupport,
  termsOf,
  unsupportedConcepts,
  unsupportedReason,
  validateOntology,
  validateSupport,
} from './meta/ontology.js';
export { generalize, specialize, standardProcedures } from './meta/library.js';
export { nestGrammars, unnest } from './translation/nesting.js';
export { checkEquivalence, effectOf } from './translation/equivalence.js';
export { readProse } from './natural/prose-reading.js';
export {
  machineReaders,
  readCil,
  readJvm,
  readNasm,
} from './formal/machine-reader.js';
export { readWasmBinary } from './formal/machine-reader-wasm-binary.js';
export { readJvmClass } from './formal/machine-reader-jvm-class.js';
export {
  commentGlossary,
  contextRules,
  mapComments,
  meaningRules,
  understandingRules,
} from './formal/rules.js';
export {
  isNaturalLanguage,
  isOwnNaturalLanguage,
  naturalLanguage,
  naturalLanguageIds,
  naturalLanguageSource,
  registerNaturalLanguage,
  unregisterNaturalLanguage,
} from './natural/catalog.js';
export {
  addDefinition,
  cachedLookup,
  createStandard,
  defineWord,
  expandWord,
  knownForm,
  lemmaCandidates,
  lexemeGlosses,
  naturalStandardSource,
  naturalVocabulary,
  primitiveWords,
  readDefinitionCache,
  readStandard,
  standardEntries,
  standardSize,
  standardWordLimit,
  unknownWords,
  wikidataLanguageCodes,
  wikidataLookup,
  wordsOfText,
  writeDefinitionCache,
  writeStandard,
} from './natural/standards.js';
export {
  languageVocabulary,
  loadLanguageVersion,
  readLanguageVersion,
  vocabularyChanges,
  writeLanguageVersion,
} from './formal/vocabulary.js';
export {
  baseNaturalLanguageIds,
  naturalLanguageVersions,
  preferredNaturalVersion,
  primesVersion,
} from './natural/variants.js';
export {
  languageVersions,
  mergeSyntax,
  registerLanguageVersion,
  splitVersion,
  unregisterLanguageVersion,
  versionsOf,
} from './formal/versions.js';
export {
  commentDictionary,
  detectCommentLanguage,
  rankProse,
  translateCommentText,
} from './natural/comments.js';
export {
  translateComments,
  translateProgramComments,
} from './translation/comment-language.js';
export {
  identifierDictionary,
  translateIdentifiers,
  translateProgramIdentifiers,
} from './translation/identifier-language.js';
export { readNatural } from './natural/reader.js';
export { writeNatural } from './natural/writer.js';
export {
  checkDescription,
  checkText,
  semanticPrimes,
} from './natural/rules.js';
export { createProgramTranslator } from './translation/program.js';
export { rankInterpretations } from './translation/referents.js';
export * as commonLibrary from './common-library.mjs';
export {
  createSourceSyntaxCodec,
  readSourceDocument,
  writeSourceDocument,
} from './translation/source-document.js';
export { createTranslationServer } from './server.js';
export {
  formatRules,
  readRules,
  ruleStages,
} from './translation/rules-notation.js';
export {
  executeProgram,
  translateLive,
  editStandards,
  editRules,
} from './live/api.js';
export { simplify } from './live/simplify.js';
export { translateQuestion } from './questions/lookup.js';
export { discoverQuestion } from './questions/discovery.js';
