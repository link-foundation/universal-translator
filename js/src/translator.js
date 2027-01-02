import { readSelectionBinary } from './formal/machine-reader-wasm-selection.js';
import { readScalarSelection } from './meta/scalar-selections.js';
import { lowerRegex } from './formal/regex-lowering.js';
import { lowerNamedActions } from './meta/named-actions.js';
import { lowerLocalRecords } from './formal/record-scalars.js';
import { dictionaryMeta, retainLayout } from './meta/source-layout.js';
import {
  readLookup,
  writeLookup,
  lookupOf,
  lookupDialect,
} from './questions/lookup.js';
import {
  recoverModule,
  supportsModule,
  withModuleFallback,
} from './rust-python.js';
import { lowerWorkers, readWorkers } from './formal/machine-workers.js';
import { lowerCClosures } from './formal/c-closures.js';
import {
  lowerMachineClosures,
  readMachineClosures,
} from './formal/machine-closures.js';
import {
  lowerMachineObjects,
  readMachineObjects,
} from './formal/machine-objects.js';
import {
  checkCrystalConversions,
  checkFilledArrayLengths,
} from './formal/arrays.js';
import {
  boundedGrowth,
  checkFortranAppends,
  localGrowth,
  usesFixedAppendStorage,
} from './formal/c-array-growth.js';
import {
  supportsCharacterInput,
  supportsFilesystem,
  supportsFileBytes,
  supportsFileAppend,
  supportsTextFiles,
  supportsStandardInput,
  supportsProcessArguments,
  supportsSystemLibrary,
} from './formal/io.js';
import {
  runtimeOperations,
  usesNativeByteText,
} from './meta/runtime-operations.js';
import {
  checkPythonSlices,
  recognizeAbstractTextComparisons,
  supportsRuntimeOperation,
} from './formal/runtime-operations.js';
// Grammar-based translation pipeline:
//
//   source text --parse--> source tree --understanding rules--> meta program
//     --type inference--> typed meta program --meaning rules-->
//     --custom meta layers--> --context rules--> --emit--> target text
//
// Every stage is a replaceable function that can also be decorated (see
// translation/decorators.js), and every rule list is ordinary data, so
// callers can add, remove, reorder or decorate rules.

import {
  grammarLanguageIds,
  scalarLanguageIds,
  queryLanguageIds,
  languageSyntax,
} from './formal/languages.js';
import { parseProgram } from './formal/parser.js';
import {
  contextRules,
  inferCompoundMutability,
  inferMutability,
  meaningRules,
  understandingRules,
} from './formal/rules.js';
import { inferTypes } from './meta/types.js';
import {
  lowerConditionalRestarts,
  usesConditionalRestart,
} from './meta/loop-control.js';
import { lowerScalarImports } from './meta/scalar-imports.js';
import { lowerSqlOutput } from './meta/sql-values.js';
import {
  lowerIntegerArithmetic,
  normalizeMachineIntegerZero,
} from './meta/integer-arithmetic.js';
import {
  lowerEvaluationOrder,
  raiseEvaluationOrder,
} from './meta/evaluation-order.js';
import { emitProgram } from './formal/emitter.js';
import { checkCasts } from './formal/wide-accumulators.js';
import { objectSyntax, supportsObjects } from './formal/objects.js';
import {
  lowerMachineGrowth,
  readMachineGrowth,
} from './formal/machine-growth.js';
import { supportsArrayGrowth } from './formal/array-growth.js';
import { supportsCollections } from './formal/collection-writer.js';
import {
  defineSupportGroup,
  requireConceptSupport,
  unsupportedConcepts as unsupportedConceptsOf,
} from './meta/ontology.js';
import {
  emitMachine,
  machineTargetIds,
  machineTargets,
} from './formal/machine.js';
import { machineReaders } from './formal/machine-reader.js';
import { readJvmClass } from './formal/machine-reader-jvm-class.js';
import { readWasmBinary } from './formal/machine-reader-wasm-binary.js';
import { liftProgram } from './formal/lifting.js';
import { raiseForEach } from './meta/for-each.js';
import { useCommonLibrary } from './formal/common-library.js';
import { lowerCEntry } from './formal/c-entry.js';
import { checkCommentLanguages } from './translator/options.js';
import {
  hasContracts,
  readContracts,
  writeContracts,
  requireContracts,
} from './formal/rattle-contracts.js';
import { readMacros, writeMacros } from './formal/c-macros.js';
import { readsPosition } from './formal/rattle-macros.js';
import { reconstructConcrete } from './translation/concrete-syntax.js';
import { adaptNativeCProgram, lowerCppProgram } from './formal/cpp-library.js';
import {
  pythonUtf8Declaration,
  splitVersion,
  versionsOf,
} from './formal/versions.js';
import {
  isNaturalLanguage,
  naturalLanguage,
  naturalLanguageIds,
} from './natural/catalog.js';
import { readNatural } from './natural/reader.js';
import { writeNatural } from './natural/writer.js';
import { translateCommentText } from './natural/comments.js';
import {
  adaptNaturalComments,
  translateComments,
  translateProgramComments,
} from './translation/comment-language.js';
import {
  translateIdentifiers,
  translateProgramIdentifiers,
} from './translation/identifier-language.js';
import { declaredNames } from './formal/names.js';
import { createFragmentTranslator } from './translation/fragments.js';
import { createPartialTranslator } from './translation/partial.js';
import { createRegionMapper } from './translation/region-map.js';
import { createCandidateTranslator } from './translation/candidates.js';
import { createLanguageDetector } from './translation/detect.js';
import { compileCustomRules } from './translation/custom-rules.js';
import { definitionLines } from './translation/definitions.js';
import { emittedMap, transferLayout } from './translation/layout.js';
import { applyStyle, checkStyle, hasStyle } from './translation/style.js';
import { metaForms, writeTyped } from './translator/forms.js';
import { specialize } from './meta/library.js';
import { absoluteValueSpelling } from './meta/library-members.js';
import {
  captureEmission,
  mergeLineMaps,
  runtimeRows,
} from './translation/emission-map.js';
import { markImprecision } from './meta/imprecision.js';
import { sourceTree as concreteSourceTree } from './translation/source-syntax.js';
import { unnest } from './translation/nesting.js';
import { decorateStages, mergeDecorators } from './translation/decorators.js';

const readMachine = (source, from) => machineReaders[from](source);

// The replaceable stages, in the form decorators wrap.
const defaultStages = {
  parse: parseProgram,
  infer: inferTypes,
  lift: liftProgram,
  readMachine,
  readNatural,
  emit: emitProgram,
  emitMachineCode: emitMachine,
  writeNatural,
};

// The stages a translator runs: the ones given in the settings or the
// defaults, wrapped by the decorators of the settings.
const buildStages = (settings) =>
  decorateStages(
    Object.fromEntries(
      Object.entries(defaultStages).map(([stage, standard]) => [
        stage,
        settings[stage] ?? standard,
      ])
    ),
    settings.decorate
  );

// Keep layout rereads private while preserving the public stage trace.
function scopedTrace(reportTrace) {
  let tracing = reportTrace !== undefined;
  const trace = (...args) => {
    if (tracing) {
      reportTrace(...args);
    }
  };
  // Materialize the extra concrete record only for an active trace.
  trace.source = (source, language, tree) => {
    if (tracing) {
      reportTrace('parsed', concreteSourceTree(source, language, tree));
    }
  };
  const withoutTrace = (read) => {
    const previous = tracing;
    tracing = false;
    try {
      return read();
    } finally {
      tracing = previous;
    }
  };
  return { trace, withoutTrace };
}

const modes = ['context-dependent', 'literal', 'same-effect'];

const applyRules = (tree, rules, context) =>
  rules.reduce((current, rule) => rule(current, context), tree);

// The comments can be in a natural language of their own.
function inCommentLanguage(
  program,
  { commentLanguage, commentFrom, translateComment }
) {
  return commentLanguage
    ? translateProgramComments(program, {
        from: commentFrom,
        to: commentLanguage,
        translateComment,
      })
    : program;
}

// The declared names can be words of a natural language of their own too.
function inIdentifierLanguage(
  program,
  { identifierLanguage, identifierFrom, translateComment }
) {
  return identifierLanguage
    ? translateProgramIdentifiers(program, {
        from: identifierFrom,
        to: identifierLanguage,
        translateComment,
      })
    : program;
}

// A mode, a target and the common library must go together.
function checkTarget(to, mode, commonLibrary) {
  if (!modes.includes(mode)) {
    throw new Error(`Unsupported mode "${mode}"`);
  }
  if (commonLibrary && machineTargetIds.includes(to)) {
    throw new Error(`Machine targets have no common library (${to})`);
  }
  if (commonLibrary && scalarLanguageIds.includes(splitVersion(to).id)) {
    throw new Error(`Scalar targets have no common library (${to})`);
  }
  if (commonLibrary && queryLanguageIds.includes(splitVersion(to).id)) {
    throw new Error(`Query languages have no common library (${to})`);
  }
  const natural = isNaturalLanguage(to);
  if (natural && commonLibrary) {
    throw new Error(`Natural languages have no common library (${to})`);
  }
  if (!natural && !lookupDialect(to)) {
    languageSyntax(to);
  }
}

// The target groups the support declarations (data/ontology/support.lino)
// may name besides single languages.
defineSupportGroup('machine', machineTargetIds);
defineSupportGroup('writer-natural', isNaturalLanguage);
defineSupportGroup('writer-without-stepped-range', (target) => {
  if (isNaturalLanguage(target)) {
    return !naturalLanguage(target).templates['for-stepped']?.length;
  }
  const { id } = splitVersion(target);
  if (machineTargetIds.includes(id)) {
    return false;
  }
  return (
    ['javascript@es5', 'swift@1'].includes(target) ||
    ![
      'python',
      'go',
      'javascript',
      'typescript',
      'lua',
      'julia',
      'kotlin',
      'matlab',
      'r',
      'ruby',
      'rust',
      'scala',
      'swift',
    ].includes(id)
  );
});
defineSupportGroup(
  'writer-character-input',
  (target) => !isNaturalLanguage(target) && !supportsCharacterInput(target)
);
defineSupportGroup(
  'writer-standard-input',
  (target) => !isNaturalLanguage(target) && !supportsStandardInput(target)
);
defineSupportGroup(
  'writer-file-lines',
  (target) => !isNaturalLanguage(target) && !supportsTextFiles(target)
);
defineSupportGroup(
  'writer-io',
  (target) => !isNaturalLanguage(target) && !supportsTextFiles(target)
);
defineSupportGroup(
  'writer-filesystem',
  (target) => !isNaturalLanguage(target) && !supportsFilesystem(target)
);
defineSupportGroup(
  'writer-file-append',
  (target) => !isNaturalLanguage(target) && !supportsFileAppend(target)
);
defineSupportGroup(
  'writer-file-bytes',
  (target) => !isNaturalLanguage(target) && !supportsFileBytes(target)
);
defineSupportGroup(
  'writer-process-arguments',
  (target) => !isNaturalLanguage(target) && !supportsProcessArguments(target)
);
defineSupportGroup('grammar', grammarLanguageIds);
defineSupportGroup(
  'writer-array-growth',
  (target) => !isNaturalLanguage(target) && !supportsArrayGrowth(target)
);
defineSupportGroup(
  'writer-collections',
  (target) =>
    !isNaturalLanguage(target) &&
    !machineTargetIds.includes(target) &&
    !supportsCollections(target)
);
defineSupportGroup(
  'writer-system-library',
  (target) => !isNaturalLanguage(target) && !supportsSystemLibrary(target)
);
defineSupportGroup(
  'writer-objects',
  (target) =>
    !isNaturalLanguage(target) &&
    !machineTargetIds.includes(target) &&
    !supportsObjects(target)
);

defineSupportGroup(
  'writer-absolute-value',
  (target) =>
    !isNaturalLanguage(target) &&
    !machineTargetIds.includes(target) &&
    !absoluteValueSpelling(splitVersion(target).id) &&
    !supportsRuntimeOperation('IntegerAbs', target)
);
defineSupportGroup(
  'writer-documentation',
  (target) =>
    !['javascript', 'typescript', 'python'].includes(splitVersion(target).id)
);
defineSupportGroup(
  'writer-question',
  (target) =>
    !isNaturalLanguage(target) &&
    !['javascript', 'typescript', 'python'].includes(splitVersion(target).id)
);

for (const [kind, { capability }] of Object.entries(runtimeOperations)) {
  defineSupportGroup(
    `writer-${capability}`,
    (target) =>
      !isNaturalLanguage(target) && !supportsRuntimeOperation(kind, target)
  );
}

// Machine code and lookup dialects are read and written as whole programs only.
const requiresWholeProgram = (from, to) =>
  machineTargetIds.includes(to) ||
  lookupDialect(from) ||
  lookupDialect(to) ||
  (!isNaturalLanguage(from) && languageSyntax(from).machine);

// The result of partial translation for a text translated as a whole.
function completeResult(text, source) {
  const lines = source.split('\n').filter((line) => line.trim()).length;
  return {
    text,
    complete: true,
    errors: [],
    lines,
    readLines: lines,
    coverage: 1,
    prose: [],
  };
}

// Two programming languages share a layout: the target keeps the spaces and
// the blank lines around the code of the source (layout 'source', the
// default) or is written as its emitter lays it out (layout 'target'). Both
// map the lines of the target to the lines of the source.
const layouts = ['source', 'target'];

const programming = (id) =>
  !isNaturalLanguage(id) && !lookupDialect(id) && !languageSyntax(id).machine;

// The declaration belongs before source-layout whitespace. Fragments can
// also acquire non-ASCII text after they are extracted from their wrapper.
function python2Output(text, target, lineMap = [], semantic = []) {
  if (target !== 'python@2') {
    return { text, lineMap };
  }
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim());
  if (start < 0) {
    return { text, lineMap };
  }
  const declaration = start + Number(lines[start].startsWith('#!'));
  const existing = lines[declaration]?.trimEnd() === pythonUtf8Declaration;
  if (!existing && !/\P{ASCII}/u.test(text)) {
    return { text, lineMap };
  }
  const body = declaration + Number(existing);
  const header = lines.slice(start, declaration);
  const ending = lines[start].endsWith('\r') ? '\r' : '';
  header.push(existing ? lines[declaration] : pythonUtf8Declaration + ending);
  const authored = semantic.some(([, to]) => to === declaration);
  const adjusted = lineMap
    .filter(([, to]) => !existing || to !== declaration || authored)
    .map(([from, to]) => {
      if (to < start) {
        return [from, to + header.length];
      }
      if (to < body) {
        return [from, to - start];
      }
      return [from, to + Number(!existing)];
    });
  return {
    text: [...header, ...lines.slice(0, start), ...lines.slice(body)].join(
      '\n'
    ),
    lineMap: adjusted,
  };
}

function portableTranslation(toMeta, writeMeta) {
  return function portable(source, from, to, options) {
    const kept = canTranslateInPlace(from, to, options)
      ? inPlace(source, from, options, toMeta)
      : undefined;
    if (kept !== undefined) {
      return kept;
    }
    const meta = toMeta(source, from);
    const text = writeMeta(meta, to, { ...options, from });
    // Macro expansion observes the original coordinates. Reuse the concrete
    // layout only when adaptation and output rules left the emission intact.
    if (
      from === to &&
      splitVersion(to).id === 'rattle' &&
      readsPosition(source) &&
      text === writeContracts(emitProgram(meta, to), meta, true)
    ) {
      return reconstructConcrete(meta.layout.syntax);
    }
    return text;
  };
}

// All-or-nothing translation writes the target in the style asked for.
function styledText(translateWhole) {
  return (source, from, to, options = {}) => {
    checkStyle(options);
    const text = translateWhole(source, from, to, options);
    const styled =
      hasStyle(options) && programming(to)
        ? applyStyle(text, languageSyntax(to), options).text
        : text;
    return python2Output(styled, to).text;
  };
}

function withLayout(result, source, from, to, options) {
  if (!programming(from) || !programming(to)) {
    return result;
  }
  const fromSyntax = languageSyntax(from);
  const toSyntax = languageSyntax(to);
  const { text, lines: aligned } = transferLayout(
    source,
    result.text,
    fromSyntax,
    toSyntax,
    {
      respace:
        options.layout !== 'target' &&
        !hasStyle(options) &&
        !(
          from === to &&
          options.commentLanguage &&
          !options.identifierLanguage
        ),
      language: splitVersion(to).id,
    }
  );
  // Helper punctuation must not attach to unrelated statements. Only
  // constrain lexical fallback here, leaving explicit emission origins intact.
  const before = runtimeRows(source, source, fromSyntax);
  const after = runtimeRows(result.text, text, toSyntax);
  const lines =
    before.size || after.size
      ? aligned.filter(([a, b]) => before.get(a) === after.get(b))
      : aligned;
  if (!hasStyle(options)) {
    return { ...result, text, lineMap: lines };
  }
  // A style lays the target out anew: each line of the map (from 0) moves
  // to the line it starts at (from 1).
  const styled = applyStyle(text, toSyntax, options);
  return {
    ...result,
    text: styled.text,
    lineMap: lines.map(([line, target]) => [line, styled.starts[target] - 1]),
  };
}

// Between two natural languages a sentence no controlled template reads is
// prose, translated freely with the vocabulary (or the caller's
// translateComment).
function translateProse(text, from, to, options = {}) {
  if (!isNaturalLanguage(from) || !isNaturalLanguage(to)) {
    return undefined;
  }
  const translateText = options.translateComment ?? translateCommentText;
  return translateText(text, { from, to });
}

// Same code, other comment or identifier language: change only the
// comments and the declared names, in place, so every other character of
// the code stays (`toMeta` reads the names it declares). Undefined when
// only the meta program can rename.
function inPlace(source, language, options, toMeta) {
  const { commentLanguage, commentFrom, translateComment } = options;
  const { identifierLanguage, identifierFrom } = options;
  let text = source;
  if (identifierLanguage) {
    const declared = declaredNames(toMeta(source, language));
    text = translateIdentifiers(text, language, declared, {
      from: identifierFrom,
      to: identifierLanguage,
      translateComment,
    });
    if (text === undefined) {
      return undefined;
    }
  }
  return commentLanguage
    ? translateComments(text, language, {
        from: commentFrom,
        to: commentLanguage,
        translateComment,
      })
    : text;
}

function canTranslateInPlace(
  from,
  to,
  { commentLanguage, identifierLanguage, functionNaming, variableNaming }
) {
  return (
    from === to &&
    !functionNaming &&
    !variableNaming &&
    ((commentLanguage && !identifierLanguage) ||
      (identifierLanguage &&
        !isNaturalLanguage(from) &&
        !languageSyntax(from).machine))
  );
}

// Partial translation (the default of the command line, the server and the
// web demo) keeps every part it can translate and marks the rest;
// all-or-nothing translation throws at the first part it cannot read.
function partialTranslator(translate, fragments, partial, withoutTrace) {
  const mapRegions = createRegionMapper({ ...fragments, ...partial });
  function readAll(source, from, to, options) {
    if (!source.trim()) {
      return completeResult(source, source);
    }
    const whole = options.fragment ? fragments.translateFragment : translate;
    try {
      return completeResult(whole(source, from, to, options), source);
    } catch (error) {
      // Strict editor requests still need mappings for a successful read.
      if (
        options.allOrNothing ||
        requiresWholeProgram(from, to) ||
        hasContracts(source, splitVersion(from).id) ||
        readMacros(source, splitVersion(from).id)
      ) {
        throw error;
      }
      return recoverModule(
        source,
        from,
        to,
        options,
        partial.translatePartial(source, from, to, options)
      );
    }
  }
  return (source, from, to, options = {}) => {
    checkCommentLanguages(options);
    if (options.layout !== undefined && !layouts.includes(options.layout)) {
      throw new Error(`Unsupported layout "${options.layout}"`);
    }
    checkStyle(options);
    const { result, emissions } = captureEmission(() =>
      readAll(source, from, to, options)
    );
    const placed = withLayout(result, source, from, to, options);
    const syntax =
      isNaturalLanguage(to) || lookupDialect(to) ? {} : languageSyntax(to);
    const semantic = emittedMap(
      emissions,
      source,
      placed.text,
      splitVersion(to).id,
      syntax
    );
    const { text, lineMap: emittedLines } = python2Output(
      placed.text,
      to,
      mergeLineMaps(semantic, placed.lineMap ?? [], placed.errors),
      semantic
    );
    const sourceSyntax =
      isNaturalLanguage(from) || lookupDialect(from)
        ? {}
        : languageSyntax(from);
    const lineMap = definitionLines(
      [source, text],
      [sourceSyntax, syntax],
      emittedLines
    );
    const translation = {
      ...placed,
      text,
      lineMap,
      regionMap: withoutTrace(() =>
        mapRegions(source, text, from, to, lineMap)
      ),
    };
    if (result.recoveredProgram) {
      Object.defineProperty(translation, 'recoveredProgram', {
        value: result.recoveredProgram,
        enumerable: false,
      });
    }
    return translation;
  };
}

// A meta program in its special form, without the readings of its nested
// texts, with the empty lists of a program that a hand-written one may
// leave out.
function completed(meta) {
  const special = inferCompoundMutability(specialize(unnest(meta)));
  return special.kind === 'Program'
    ? {
        ...special,
        comments: special.comments ?? [],
        imports: special.imports ?? [],
        functions: special.functions ?? [],
      }
    : special;
}

// The grammar languages with their versions, then the machine targets.
function listLanguages() {
  return [
    ...[...grammarLanguageIds, ...scalarLanguageIds, ...queryLanguageIds].map(
      (id) => {
        const versions = versionsOf(id);
        return {
          id,
          label: languageSyntax(id).label,
          ...(scalarLanguageIds.includes(id) ? { scalar: true } : {}),
          ...(queryLanguageIds.includes(id) ? { query: true } : {}),
          ...(versions.length ? { versions } : {}),
        };
      }
    ),
    ...machineTargetIds.map((id) => ({
      id,
      label: machineTargets[id].label,
      machine: true,
    })),
  ];
}

function sequenceProgram(program, settings) {
  const sequence = lowerEvaluationOrder(program, settings);
  // Encode the synthetic cursor with the other machine names.
  return machineTargetIds.includes(settings.to)
    ? boundedGrowth(sequence, false)
    : sequence;
}

function adaptProgram(program, settings) {
  const original = adaptNativeCProgram(program, settings);
  if (machineTargetIds.includes(settings.to)) {
    return lowerMachineGrowth(
      lowerMachineClosures(lowerMachineObjects(lowerWorkers(original)))
    );
  }
  const native = ['c', 'objc', 'ada', 'pascal', 'zig'].includes(settings.to)
    ? lowerCClosures(original, settings.to === 'objc' ? 'c' : settings.to)
    : original;
  if (['ada', 'bash', 'lean', 'pascal', 'zig'].includes(settings.to)) {
    return localGrowth(native, settings.to);
  }
  return usesFixedAppendStorage(settings.to)
    ? localGrowth(
        boundedGrowth(native, false),
        settings.to === 'java' ? settings.target : settings.to
      )
    : lowerSqlOutput(
        settings.to === 'sql' ? boundedGrowth(native, false) : native,
        settings.to
      );
}

const listNaturalLanguages = () =>
  naturalLanguageIds().map((id) => {
    const { label, base } = naturalLanguage(id);
    return { id, label, ...(base ? { base } : {}) };
  });

function createMachineTyper({ lift, infer }, meaning, trace, custom) {
  const typeMachine = (machine, from, source, stopAfterLift = false) => {
    // Lifted instructions have no declaration annotations before inference.
    const raw = boundedGrowth(
      raiseForEach(
        readWorkers(readMachineObjects(readMachineClosures(lift(machine))))
      ),
      true,
      {
        untyped: true,
      }
    );
    const lifted = inferMutability(readMachineGrowth(raw));
    return typeLifted(lifted, from, source, stopAfterLift);
  };
  function typeLifted(lifted, from, source, stopAfterLift) {
    if (source !== undefined) {
      trace.source(source, from, lifted);
    }
    trace('lifted', lifted);
    if (stopAfterLift) {
      return lifted;
    }
    const typed = applyRules(infer(custom.parsed(lifted, from)), meaning, {
      from,
    });
    trace('typed', typed);
    return custom.generalized(typed, from);
  }
  return { typeMachine, typeLifted };
}

function createBinaryTranslator(toMeta, from, writeMeta) {
  const styled = styledText((bytes, from, to, options) => {
    const adjusted = normalizeMachineIntegerZero(
      toMeta(bytes),
      splitVersion(to).id
    );
    return writeMeta(adjusted, to, { ...options, from });
  });
  return (bytes, to, options) => styled(bytes, from, to, options);
}

function binaryMethods(typeMachine, typeLifted, writeMeta) {
  const toMetaWasm = (bytes) => {
    const selection = readSelectionBinary(bytes);
    return markImprecision(
      selection
        ? typeLifted(selection, 'wat')
        : typeMachine(readWasmBinary(bytes), 'wat')
    );
  };
  const toMetaJvmClass = (bytes) =>
    markImprecision(typeMachine(readJvmClass(bytes), 'jvm'));
  return {
    [writeTyped]: styledText((meta, from, to, options) =>
      writeMeta(meta, to, { ...options, from })
    ),
    toMetaWasm,
    toMetaJvmClass,
    translateWasm: createBinaryTranslator(toMetaWasm, 'wat', writeMeta),
    translateJvmClass: createBinaryTranslator(toMetaJvmClass, 'jvm', writeMeta),
  };
}

// Write an adapted program in a language, a machine target or words, once
// the target is checked to support every concept the program needs.
// Whether the support declarations apply: words can describe any program,
// and a language can write back what was read from it; another language
// cannot write every concept.
function supportApplies(to, from) {
  const readBack =
    from !== undefined && splitVersion(from).id === splitVersion(to).id;
  return !isNaturalLanguage(to) && !readBack;
}

// Refuse a program the target cannot write faithfully.
function requireSupport(adapted, to, from) {
  requireConceptSupport(adapted, to, { readBack: !supportApplies(to, from) });
}

// The declarations of the common library route: a print becomes library
// calls, so the route is refused what the library cannot write, even by the
// language the program was read from.
const commonLibraryRoute = { readBack: true, ways: ['common-library'] };

// Refuse a program the common library route cannot write faithfully.
function requireRouteSupport(transformed, to) {
  requireConceptSupport(transformed, to, commonLibraryRoute);
  return transformed;
}

function adaptContracts(meta, to, options, adapt) {
  requireContracts(meta, splitVersion(to).id);
  const output = adapt(meta, to, options);
  return meta.rattle ? { ...output, rattle: meta.rattle } : output;
}

function writeTarget(stages, adapted, to, from, options) {
  requireContracts(adapted, splitVersion(to).id);
  if (adapted.kind === 'CDefinitions') {
    return writeMacros(adapted, splitVersion(to).id, options.cppMacros);
  }
  const lookup = lookupOf(adapted);
  if (lookup) {
    return writeLookup(lookup, to, options.questionApi);
  }
  const natural = isNaturalLanguage(to);
  const machine = machineTargetIds.includes(to);
  requireSupport(adapted, to, from);
  if (natural) {
    return stages.writeNatural(adapted, to);
  }
  if (machine) {
    return stages.emitMachineCode(adapted, to);
  }
  const text = stages.emit(adapted, to);
  return splitVersion(to).id === 'rattle'
    ? writeContracts(text, adapted, !from || splitVersion(from).id === 'rattle')
    : text;
}

// The settings of the rules for a target: the rules adapt to the language;
// only writing depends on its version.
function settingsOf(to, options = {}) {
  checkStyle(options);
  const {
    from = to,
    mode = 'context-dependent',
    commonLibrary = false,
  } = options;
  checkTarget(to, mode, commonLibrary);
  // Words carry no syntax of their own, so a program read from words is
  // adapted as if it had been written in the target language.
  return {
    from: splitVersion(isNaturalLanguage(from) ? to : from).id,
    to: splitVersion(to).id,
    // The target with its version, for the rules that depend on it.
    target: to,
    mode,
    ...(options.functionNaming && { functionNaming: options.functionNaming }),
    ...(options.variableNaming && { variableNaming: options.variableNaming }),
  };
}

// The refusals of the route first, then those of the target it does not
// already name.
const routeFirst = (route, own) => [
  ...route,
  ...own.filter(({ concept }) =>
    route.every((found) => found.concept !== concept)
  ),
];

function validateInferredArrays(program, language, from) {
  switch (language) {
    case 'python':
      return checkPythonSlices(program, from);
    case 'javascript':
    case 'typescript':
      return checkFilledArrayLengths(program);
    case 'fortran':
      return checkFortranAppends(program);
    case 'crystal':
      return checkCrystalConversions(program);
    default:
      return program;
  }
}

function typeFormal(infer, meaning, program, from, reading = false) {
  const language = splitVersion(from).id;
  const input = usesNativeByteText(language)
    ? { ...program, nativeByteText: true }
    : program;
  const source = reading ? { ...input, memberLanguage: from } : input;
  const initial = infer(source);
  const inferred = reading
    ? validateInferredArrays(initial, language, from)
    : initial;
  const typed =
    reading && ['c', 'objc', 'java', 'kotlin'].includes(language)
      ? checkCasts(inferred, language)
      : inferred;
  const result = applyRules(typed, meaning, { from });
  return reading && ['c', 'objc'].includes(language)
    ? raiseEvaluationOrder(result, { arraysOnly: true })
    : result;
}

export function createGrammarTranslator(settings = {}) {
  return buildTranslator(settings);
}

// For the one-source-language comparison worker only. Keep at most one
// typed input while trying several targets. The target read-back must
// always parse the actual emitted text, even when its spelling is identical.
export function createDirectionTranslator(language, settings = {}) {
  return buildTranslator(settings, (read) => {
    let previous;
    return (text, from) => {
      if (from !== language) {
        return read(text, from);
      }
      if (!previous || previous.text !== text) {
        previous = { text, meta: read(text, from) };
      }
      return previous.meta;
    };
  });
}

function capabilityMethods(toMeta, transform, adapt) {
  // The capabilities a program read by `toMeta` needs that a translation
  // does not support (data/ontology/support.lino): what `fromMeta` would
  // refuse, with the reason, or an empty list when the whole program can be
  // written. The common library route is checked before the target, so its
  // refusals come first. A program is read once and asked about every
  // target.
  const unsupportedConceptsOfMeta = (meta, to, options = {}) => {
    requireContracts(meta, splitVersion(to).id);
    if (meta.kind === 'CDefinitions') {
      writeMacros(meta, splitVersion(to).id, options.cppMacros);
      return [];
    }
    const lookup = lookupOf(meta);
    if (lookup) {
      writeLookup(lookup, to, options.questionApi);
      return [];
    }
    const { commonLibrary = false, ...rest } = options;
    const route =
      commonLibrary && !isNaturalLanguage(to)
        ? unsupportedConceptsOf(
            transform(meta, settingsOf(to, options)),
            to,
            commonLibraryRoute
          )
        : [];
    const own = unsupportedConceptsOf(adapt(meta, to, rest), to, {
      readBack: !supportApplies(to, options.from),
    });
    return routeFirst(route, own);
  };

  // What `translate` would refuse, with the reason.
  const unsupportedConcepts = (source, from, to, options = {}) =>
    supportsModule(source, from, to, options)
      ? []
      : unsupportedConceptsOfMeta(toMeta(source, from), to, {
          ...options,
          from,
        });

  return { unsupportedConcepts, unsupportedConceptsOfMeta };
}

function sourceReader({
  understanding,
  custom,
  stages,
  typeMachine,
  parse,
  trace,
  meaning,
  infer,
}) {
  // The parser's concrete record belongs to layout. Never feed tokens or
  // trivia through an ontology rewrite as if they were executable nodes.
  function parseMeta(text, from) {
    const source = custom.source(text, from);
    const lookup =
      readLookup(source, from) ?? readMacros(source, splitVersion(from).id);
    if (lookup || isNaturalLanguage(from)) {
      const reading =
        lookup ??
        inferMutability(
          stages.readNatural(source, from, custom.naturalLanguage(from))
        );
      trace.source(source, from, reading);
      trace(isNaturalLanguage(from) ? 'read' : 'understood', reading);
      return {
        kind: 'SourceProgram',
        language: from,
        program: custom.parsed(reading, from),
      };
    }
    const syntax = languageSyntax(from);
    const selection = syntax.machine
      ? readScalarSelection(source, from)
      : undefined;
    if (syntax.machine && !selection) {
      const reading = typeMachine(
        stages.readMachine(source, from),
        from,
        source,
        true
      );
      return {
        kind: 'SourceProgram',
        language: from,
        program: custom.parsed(reading, from),
      };
    }
    const native = readContracts(source, syntax);
    const tree =
      selection ??
      (native
        ? parse(native.code, {
            ...syntax,
            preserveBorrows: true,
            rattleStructures: native.contracts.structures,
            rattleAliases: new Set([
              ...native.imports,
              ...native.contracts.structures
                .filter((item) => item.kind === 'RattleTypeAlias')
                .map(({ name }) => name),
            ]),
          })
        : parse(source, syntax));
    trace('parsed', tree);
    const { syntax: concrete, ...parsed } = tree;
    return {
      ...custom.parsed(parsed, from),
      language: from,
      ...(native && { rattle: native.contracts }),
      syntax: !native && source === text ? concrete : undefined,
    };
  }

  function understand(sourceTree) {
    const { language: from, program: reading } = sourceTree;
    if (reading) {
      const typed =
        lookupOf(reading) || reading.kind === 'CDefinitions'
          ? reading
          : applyRules(
              infer(reading),
              meaning,
              isNaturalLanguage(from) ? {} : { from }
            );
      trace('typed', typed);
      return typed;
    }
    // Keep the edition in the reading settings and the base grammar on the
    // internal tree, as emitted by the parser before serialization.
    const language = splitVersion(from).id;
    const meta = applyRules(
      language === from ? sourceTree : { ...sourceTree, language },
      understanding,
      { from }
    );
    trace('understood', meta);
    const native = sourceTree.rattle ? { ...meta, nativeRattle: true } : meta;
    const formal = typeFormal(infer, meaning, native, from, true);
    const decoded = objectSyntax(from).closures
      ? readMachineClosures(formal)
      : formal;
    const inferred = decoded === formal ? formal : infer(decoded);
    const typed = objectSyntax(from).handle
      ? readMachineObjects(inferred)
      : inferred;
    trace('typed', typed);
    return sourceTree.rattle ? { ...typed, rattle: sourceTree.rattle } : typed;
  }

  return {
    parseMeta,
    understand: (tree) => custom.generalized(understand(tree), tree.language),
  };
}

function metaCompletion(infer, meaning) {
  return (meta, to, from) => {
    const typed = typeFormal(
      infer,
      meaning,
      completed(dictionaryMeta(meta)),
      from ?? to
    );
    // A native target alone does not give abstract text pointer semantics.
    return !from &&
      usesNativeByteText(splitVersion(to).id) &&
      !meta.layout?.syntax
      ? recognizeAbstractTextComparisons(typed)
      : typed;
  };
}

function styledForms({ write, ...forms }) {
  const emit = styledText((meta, from, to, options) =>
    write(meta, to, from, options)
  );
  return metaForms({
    ...forms,
    write: (meta, to, from, options) => emit(meta, from, to, options),
  });
}

function metaWriter({ complete, writeFragment, writeMeta }) {
  // A meta program given from outside may be written in its general form
  // (calls to the standard library) and leave out empty lists and types.
  const emit = styledText((meta, from, to, options) => {
    const typed =
      meta.kind === 'CDefinitions' ? meta : complete(meta, to, from);
    return options.fragment
      ? writeFragment(typed, to, options)
      : writeMeta(typed, to, options);
  });
  return (meta, to, options = {}) => emit(meta, options.from, to, options);
}

// Transform before route and target support checks, so the writer and
// the capability report see the same scalar locals.
function metaTransform(layers) {
  return (meta, settings) => {
    const transformed = layers.reduce(
      (current, layer) => applyRules(current, layer, settings),
      meta
    );
    return lowerLocalRecords(transformed, settings.target);
  };
}

function lowerValues(program, target) {
  return lowerNamedActions(lowerRegex(program, target), target);
}

function lowerObjects(program, settings, meta) {
  const { handle, closures } = objectSyntax(settings.target);
  const objects = handle
    ? lowerMachineObjects(program, handle, settings.to)
    : program;
  // Native Rattle function items coerce to pointers at the binding or call site.
  return closures && !meta.rattle
    ? lowerMachineClosures(objects, handle, settings.to)
    : objects;
}

function buildTranslator(settings, wrapReader = (read) => read) {
  const {
    understanding = understandingRules,
    meaning = meaningRules,
    context = contextRules,
    layers = [],
    trace: reportTrace,
    rules = {},
  } = settings;
  const { trace, withoutTrace } = scopedTrace(reportTrace);
  const stages = buildStages(settings);
  const { parse, infer, emit } = stages;
  // Rules given as data (see translation/custom-rules.js).
  const custom = compileCustomRules(rules);
  const { typeMachine, typeLifted } = createMachineTyper(
    stages,
    meaning,
    trace,
    custom
  );
  const transform = metaTransform([...layers, ...custom.layers]);

  // The typed meta program of a text, with what its reading lost marked.
  const toMeta = wrapReader((text, from) => {
    const tree = parseMeta(text, from);
    return retainLayout(
      markImprecision(understand(tree)),
      text,
      from,
      tree.syntax
    );
  });

  const { parseMeta, understand } = sourceReader({
    understanding,
    custom,
    stages,
    typeMachine,
    parse,
    trace,
    meaning,
    infer,
  });

  // Run the custom layers and the context rules for a target. A natural
  // target receives the transformed program, since it has no syntax to
  // adapt to.
  const adapt = (meta, to, options) =>
    custom.adapted(adaptContracts(meta, to, options, adaptToTarget), to);
  function adaptToTarget(meta, to, options = {}) {
    const { commonLibrary = false } = options;
    if (lookupDialect(to) && (!lookupOf(meta) || commonLibrary)) {
      throw new Error(`Expected one lookup question for ${to}`);
    }
    const settings = settingsOf(to, options);
    if (meta.kind === 'CDefinitions') {
      return meta;
    }
    const natural = isNaturalLanguage(to);
    // The common library route is one more meta layer, run last; the
    // declarations naming the route refuse the program before it is taken.
    const specialized = lowerValues(transform(meta, settings), settings.to);
    const routed = commonLibrary
      ? useCommonLibrary(requireRouteSupport(specialized, to))
      : specialized;
    const transformed = inIdentifierLanguage(
      lowerCEntry(lowerCppProgram(routed, settings.to), settings.to, {
        writing: true,
      }),
      options
    );
    trace('transformed', transformed);
    if (lookupOf(transformed)) {
      return transformed;
    }
    const ordered = ['python', 'javascript', 'typescript'].includes(settings.to)
      ? raiseEvaluationOrder(transformed)
      : transformed;
    const scalar = lowerScalarImports(ordered, settings);
    const lowered = lowerIntegerArithmetic(scalar, settings);
    const rounded =
      natural || isNaturalLanguage(options.from)
        ? adaptNaturalComments(lowered, options.from, to, settings)
        : lowered;
    if (natural) {
      return inCommentLanguage(rounded, options);
    }
    const sequenced = sequenceProgram(
      lowerObjects(rounded, settings, meta),
      settings
    );
    const adapted = lowerConditionalRestarts(
      adaptProgram(applyRules(sequenced, context, settings), settings),
      usesConditionalRestart(settings.to)
    );
    trace('adapted', adapted);
    return inCommentLanguage(adapted, options);
  }

  // Write an adapted program in a language, a machine target or words.
  const write = (adapted, to, from, options = {}) =>
    custom.output(writeTarget(stages, adapted, to, from, options), to);

  const writeMeta = (meta, to, options = {}) =>
    write(adapt(meta, to, options), to, options.from, options);
  const translate = withModuleFallback(portableTranslation(toMeta, writeMeta));

  const fragments = createFragmentTranslator({
    toMeta,
    understand,
    adapt,
    write,
    emit: (adapted, to) => custom.output(emit(adapted, to), to),
    requireSupport,
  });
  const complete = metaCompletion(infer, meaning);
  const fromMeta = metaWriter({
    complete,
    writeFragment: fragments.writeFragment,
    writeMeta,
  });
  fragments.translateFragment = withModuleFallback(fragments.translateFragment);
  const partial = createPartialTranslator({ ...fragments, translateProse });
  const translatePartial = partialTranslator(
    translate,
    fragments,
    partial,
    withoutTrace
  );

  return {
    languages: listLanguages,
    naturalLanguages: listNaturalLanguages,
    ...styledForms({ toMeta, parseMeta, understand, adapt, write, complete }),
    ...binaryMethods(typeMachine, typeLifted, writeMeta),
    fromMeta,
    translate: styledText(translate),
    ...capabilityMethods(toMeta, transform, adapt),
    translatePartial,
    translateCandidates: createCandidateTranslator(translatePartial),
    parsePartial: partial.parsePartial,
    // The same translator with other data rules.
    withRules: (other) =>
      createGrammarTranslator({ ...settings, rules: other }),
    // The same translator with decorators around some stages: one stage and
    // its decorator, or an object of stages and decorators (or lists of
    // them). They wrap the decorators the translator already has.
    decorate: (stage, decorator) =>
      createGrammarTranslator({
        ...settings,
        decorate: mergeDecorators(
          settings.decorate,
          typeof stage === 'string' ? { [stage]: decorator } : stage
        ),
      }),
    detectLanguage: createLanguageDetector({
      parseFragment: fragments.parseFragment,
      parsePartial: partial.parsePartial,
    }),
    parseFragment: fragments.parseFragment,
    translateFragment: styledText(fragments.translateFragment),
  };
}

let defaultTranslator;

// Translate with the default rule layers.
export function translate(source, from, to, options) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.translate(source, from, to, options);
}

// Read a fragment (a whole program, function definitions or statements)
// with the default rule layers.
export function parseFragment(source, from) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.parseFragment(source, from);
}

// Translate what can be translated and mark the rest, with the default rule
// layers.
export function translatePartial(source, from, to, options) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.translatePartial(source, from, to, options);
}

// The candidate translations of a text, the most probable first, with the
// default rule layers.
export function translateCandidates(source, from, to, options) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.translateCandidates(source, from, to, options);
}

// Read what can be read, with the default rule layers.
export function parsePartial(source, from) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.parsePartial(source, from);
}

// Rank the languages a text may be written in, likeliest first.
export function detectLanguage(source, options) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.detectLanguage(source, options);
}

// Translate a fragment with the default rule layers.
export function translateFragment(source, from, to, options) {
  defaultTranslator ??= createGrammarTranslator();
  return defaultTranslator.translateFragment(source, from, to, options);
}
