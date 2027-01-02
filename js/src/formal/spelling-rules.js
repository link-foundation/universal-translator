import perlFunctions from '../../../data/runtime/perl-functions.json' with { type: 'json' };
import phpFunctions from '../../../data/runtime/php-functions.json' with { type: 'json' };
import { functionScope } from './function-scope.js';
import {
  languageSyntax,
  namingConvention,
  scalarLanguageIds,
} from './languages.js';
import { splitVersion } from './versions.js';
import {
  asciiName,
  avoidReserved,
  declaredNames,
  encodedSymbol,
  machineSymbol,
  readMachineSymbol,
  neutralName,
  renameDeclared,
  reservedWords,
  restoreReserved,
  spellName,
} from './names.js';

const perlBuiltins = new Set(perlFunctions);
const phpBuiltins = new Set(phpFunctions);

// Escape the entire suffix family so box and box_ stay distinct in Rust.
// Python uses range() for loops and str() for text conversions.
// Go uses range and predeclared slice operations when source locals
// have the same names.
function escapedBinding(identifier, language, role) {
  const stem = identifier.replace(/_+$/u, '').toLowerCase();
  // A script's ordinary main must not shadow the target's generated entry point.
  if (
    role === 'function' &&
    stem === 'main' &&
    ['main-function', 'class-method'].includes(
      languageSyntax(language).entryPoint
    )
  ) {
    return true;
  }
  if (language === 'perl') {
    return (
      role === 'function' && perlBuiltins.has(identifier.replace(/_+$/u, ''))
    );
  }
  if (language === 'php') {
    return role === 'function' && phpBuiltins.has(stem);
  }
  if (language === 'go') {
    return ['range', 'len', 'make', 'cap', 'copy', 'append'].includes(stem);
  }
  if (language === 'lua') {
    return ['table', 'common_library', 'tostring'].includes(stem);
  }
  return ['rust', 'javascript', 'typescript'].includes(language)
    ? reservedWords[language].has(stem)
    : language === 'python' && ['range', 'str'].includes(stem);
}

const foldedBindings = new Set([
  'vb',
  'ada',
  'pascal',
  'fortran',
  'nim',
  'sql',
]);

// Fold naming conventions only where a spelling identifies one binding.
// Keep distinct names such as dog/Dog and mathematical symbols such as Δ.
export function neutralNames(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  // Native declarations and AnTT propositions share case-sensitive names.
  // Their references can live outside the tree visited by renameDeclared.
  if (language === 'rattle' && program.nativeRattle) {
    return program;
  }
  const neutral = (identifier) => {
    // A leading underscore distinguishes unused Rattle bindings and can be
    // referenced in a separately parsed contract.
    if (language === 'rattle' && identifier.startsWith('_')) {
      return identifier;
    }
    // Recursive SQLite columns use hyphens internally, while temporary
    // tables preserve the underscores in the encoded identifier.
    if (language === 'sql' && identifier.startsWith('utid-')) {
      return readMachineSymbol(identifier.replaceAll('-', '_'));
    }
    if (foldedBindings.has(language) && /^utid_/iu.test(identifier)) {
      return readMachineSymbol(identifier.toLowerCase());
    }
    return neutralName(
      language ? restoreReserved(identifier, language) : identifier
    );
  };
  if (
    ![
      ...scalarLanguageIds,
      'objc',
      'bash',
      'matlab',
      'lean',
      'rocq',
      'gml',
      ...foldedBindings,
      'javascript',
      'typescript',
      'python',
      'rust',
      'go',
      'c',
      'cpp',
      'java',
      'kotlin',
      'scala',
      'groovy',
      'dart',
      'zig',
      'd',
      'swift',
      'csharp',
      'ruby',
      'julia',
      'lua',
      'r',
      'php',
      'perl',
    ].includes(language)
  ) {
    return renameDeclared(program, neutral, Boolean(language));
  }
  const names = new Map();
  const used = new Set();
  const collisions = new Set();
  for (const identifier of declaredNames(program)) {
    const key = neutral(identifier);
    // The parser keeps "new Array" as one callee. A local constructor
    // must keep its spelling so that it still shadows the built-in.
    if (
      identifier === 'Array' &&
      ['javascript', 'typescript'].includes(language)
    ) {
      collisions.add(key);
    }
    if (used.has(key)) {
      collisions.add(key);
    }
    used.add(key);
    names.set(identifier, key);
  }
  return renameDeclared(
    program,
    (identifier, role) => {
      const key = names.get(identifier);
      if (
        ([
          'objc',
          'bash',
          'matlab',
          'gml',
          'dart',
          'lua',
          'r',
          'zig',
          'elixir',
          'agda',
          'kova',
          'blood',
          'rattle',
        ].includes(language) ||
          from === 'python@2') &&
        identifier.startsWith('utid_')
      ) {
        return readMachineSymbol(identifier);
      }
      if (
        ['ruby', 'crystal'].includes(language) &&
        /^_+\p{Lu}/u.test(identifier) &&
        !names.has(identifier.slice(1))
      ) {
        const local = identifier.slice(1);
        if (collisions.has(key) || /^[^\p{ASCII}]$/u.test(local)) {
          return local;
        }
      }
      if (
        collisions.has(key) &&
        escapedBinding(identifier, language, role) &&
        identifier.endsWith('_') &&
        !names.has(identifier.replace(/_+$/u, ''))
      ) {
        return identifier.slice(0, -1);
      }
      return collisions.has(key) || /^[^\p{ASCII}]$/u.test(identifier)
        ? identifier
        : key;
    },
    true
  );
}

// A target can merge two otherwise reversible spellings, such as dogCount
// and dogcount. Compare names after applying the target's reserved words.
function spellUniqueBindings(program, syntax, spell) {
  const folded = foldedBindings.has(syntax.id);
  // Nim ignores underscores. Fixed-width scalar codes keep adjacent
  // digits unambiguous even when a compiler drops the separators.
  const nim = syntax.id === 'nim';
  const fold = (name) => {
    const key = folded ? name.toLowerCase() : name;
    return nim ? key.replaceAll('_', '') : key;
  };
  const prefix = nim ? 'utid' : 'utid_';
  const width = nim ? 6 : 1;
  const functions = new Set(program.functions.map((item) => item.name));
  const names = new Map();
  const used = new Set();
  const collisions = new Set();
  for (const id of declaredNames(program)) {
    const role = functions.has(id) ? 'function' : 'variable';
    const name = spell(id, role);
    const key = fold(name);
    if (used.has(key)) {
      collisions.add(key);
    }
    used.add(key);
    names.set(id, name);
  }
  return renameDeclared(program, (id) => {
    const name = names.get(id);
    const key = fold(name);
    if (!folded && !collisions.has(key) && !key.startsWith(prefix)) {
      return name;
    }
    return key.startsWith(prefix) ||
      collisions.has(key) ||
      /^[^\p{ASCII}]$/u.test(id) ||
      (/^\p{ASCII}+$/u.test(id) &&
        neutralName(restoreReserved(name, syntax.id)) !== id)
      ? encodedSymbol(id, width)
      : name;
  });
}

// Agda uses underscores for argument slots. Escape the complete main
// family there, since suffixing main with an underscore is ambiguous.
function encodedEntryName(syntax, role, spelled) {
  if (syntax.id === 'agda' && spelled.startsWith('utid_')) {
    return true;
  }
  return (
    role === 'function' &&
    ((syntax.machine && spelled.toLowerCase() === 'main') ||
      (syntax.id === 'agda' && /^main_*$/iu.test(spelled)))
  );
}

function preserveIdentifier(identifier, to, nativeRattle, wildcard) {
  // Reuse native names referenced from separately parsed contracts.
  if (
    (wildcard && identifier === '_') ||
    (nativeRattle && !identifier.includes('-'))
  ) {
    return true;
  }
  // Transliterating a mathematical letter could merge Δ with D or δ with d.
  return (
    ['c', 'cpp', 'perl'].includes(to) && /^[^\p{ASCII}]$/u.test(identifier)
  );
}

// Spell every declared name in the target's naming convention.
export function spellNames(
  program,
  { from, to, target, functionNaming, variableNaming }
) {
  const syntax = languageSyntax(to);
  // This syntax belongs to one translation. Leave the shared language
  // table and the unselected role's target convention untouched.
  // SQL uses internal state column names that its reader matches literally.
  if (to !== 'sql') {
    syntax.naming = {
      function: functionNaming ?? namingConvention(syntax, 'function'),
      variable: variableNaming ?? namingConvention(syntax, 'variable'),
    };
  }
  const scoped = functionScope(program, from, to);
  if (foldedBindings.has(to)) {
    return spellUniqueBindings(scoped, syntax, (id, role) => {
      const spelled = spellName(id, namingConvention(syntax, role));
      return avoidReserved(asciiName(spelled, syntax.id, syntax), syntax.id);
    });
  }
  const nativeRattle = to === 'rattle' && program.rattle;
  const wildcard =
    to === 'rattle' && from && splitVersion(from).id === 'rattle';
  const spell = (identifier, role) => {
    if (preserveIdentifier(identifier, to, nativeRattle, wildcard)) {
      return identifier;
    }
    const spelled = spellName(identifier, namingConvention(syntax, role));
    if (encodedEntryName(syntax, role, spelled)) {
      return encodedSymbol(identifier);
    }
    // Preserve mathematical letters and escape the marker itself on ASCII targets.
    const name =
      syntax.machine ||
      ['elixir', 'kova', 'blood'].includes(to) ||
      (([
        'objc',
        'bash',
        'matlab',
        'gml',
        'dart',
        'lua',
        'r',
        'rattle',
        'zig',
      ].includes(to) ||
        target === 'python@2') &&
        (/[^\p{ASCII}]/u.test(spelled) || spelled.startsWith('utid_')))
        ? machineSymbol(identifier, spelled)
        : asciiName(spelled, to, syntax);
    // Initial capitals denote constants in Ruby and Crystal and aliases in Elixir.
    if (['ruby', 'crystal', 'elixir'].includes(to) && /^_*\p{Lu}/u.test(name)) {
      return `_${name}`;
    }
    if (escapedBinding(name, to, role)) {
      return `${name}_`;
    }
    const spelling = avoidReserved(name, to);
    return target === 'javascript@es5' &&
      ['require', 'utCommon'].includes(spelling)
      ? `${spelling}_`
      : spelling;
  };
  return functionNaming || variableNaming
    ? spellUniqueBindings(scoped, syntax, spell)
    : renameDeclared(scoped, spell);
}
