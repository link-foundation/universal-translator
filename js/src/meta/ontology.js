import { planRegexQuery } from './sqlite-regex.js';
import { planRecursion } from './sqlite-recursions.js';
import { planLookup } from './sqlite-lookup.js';
import { bashArithmetic, planReduction } from './real-reductions.js';
import {
  functionSignature,
  onlyConditionalClosures,
  onlyConditionalValues,
  onlyFunctionArguments,
} from './callables.js';
// The ontology of the meta language, described as data in data/ontology/.
//
// concepts.lino defines every term the meta language uses: node kinds and
// their fields, types, operators, and the capabilities a program may need.
// Every term is defined by links to other terms (an `is` chain that reaches
// the root term `concept`), never by prose alone; `gloss` is optional and
// never load-bearing. support.lino declares, per target, the capabilities a
// writer does not express, with a reason. A translation that needs one of
// them is refused with that reason, never written as code that looks right
// but is not (see docs/case-studies/issue-18/ARCHITECTURE.md).
//
// The documents are embedded by scripts/build-ontology-sources.mjs; Rust reads
// the same files (rust/src/meta/ontology.rs), so both engines share one
// vocabulary and one support contract.
import { parseLinks, readRelations, references } from './links.js';
import { bindingValues, resolveDefinitions } from './definitions.js';
import { ontologySources } from './ontology-sources.js';
import { scalarSelectionCapabilities } from './scalar-selections.js';
import { agdaCapabilities, agdaPlan } from './agda-equations.js';
import { isSqlOutput, isSqlSelection } from './sql-values.js';
import { mapSelections } from './map-selections.js';
import { walk } from './tree.js';
import {
  planSqliteCountedOutput,
  planSqlitePeriodicOutput,
  planSqliteProjection,
  planSqliteRecurrences,
} from './sql-recurrence.js';
import { planRepetitions } from './text-repetition.js';
import { planIntegerList } from './sqlite-list.js';
import { planIntegerFlow } from './sqlite-flow.js';
import { planIndexedArray } from './sqlite-indexed-array.js';
import { planStream } from './sqlite-stream.js';
import { planActions } from './sqlite-actions.js';
import { planFileOperations } from './sqlite-files.js';
import { planDrawLoop } from './sqlite-draw-loop.js';

const sourceOf = (file) => {
  const source = ontologySources[file];
  if (source === undefined) {
    throw new Error(`The ontology has no ${file}`);
  }
  return source;
};

// The entries of a links document whose root has the given id, each as
// { id, keys: [{ key, values: [term, ...] }] }.
function entriesOf(source, root) {
  const [document, ...rest] = readRelations(parseLinks(source));
  if (!document?.values.length || rest.length || document.id !== root) {
    throw new Error(`Expected a single ${root} document`);
  }
  return document.values.map(({ id, values }) => ({
    id,
    keys: values.map((link) => ({
      key: link.id,
      values:
        root === 'ontology' && link.id === 'binding' && link.values.length !== 1
          ? bindingValues(link.values)
          : references(link.values),
    })),
  }));
}

let loaded;
let definitions;
const member = (name, value) => {
  ontology();
  return definitions.get(name).has(value);
};

// The ontology: a map from term to its entry.
export function ontology() {
  if (!loaded) {
    const terms = new Map();
    for (const entry of entriesOf(sourceOf('concepts.lino'), 'ontology')) {
      if (terms.has(entry.id)) {
        throw new Error(`The ontology defines ${entry.id} twice`);
      }
      terms.set(entry.id, entry);
    }
    const parents = new Map(
      [...terms].map(([id, entry]) => [id, firstValues(entry, 'is')[0]])
    );
    definitions = resolveDefinitions(sourceOf('definitions.lino'), parents);
    for (const [id, members] of definitions) {
      terms.set(id, {
        id,
        keys: [
          { key: 'is', values: ['concept-set'] },
          { key: 'members', values: [...members].sort() },
        ],
      });
    }
    loaded = terms;
  }
  return loaded;
}

// Every value of a key of an entry (a key may repeat, as `with` does).
const valuesOf = (entry, key) =>
  entry.keys.filter((link) => link.key === key).map((link) => link.values);

const firstValues = (entry, key) => valuesOf(entry, key)[0] ?? [];

// The parent term of a term.
export const parentOf = (term) => firstValues(ontology().get(term), 'is')[0];

// Whether a term reaches an ancestor by following `is`.
export function reaches(term, ancestor) {
  const seen = new Set();
  let current = term;
  while (current !== undefined && !seen.has(current)) {
    if (current === ancestor) {
      return true;
    }
    seen.add(current);
    const entry = ontology().get(current);
    current = entry && firstValues(entry, 'is')[0];
  }
  return false;
}

// The terms that reach an ancestor, in file order.
export const termsUnder = (ancestor) =>
  [...ontology().keys()].filter(
    (term) => term !== ancestor && reaches(term, ancestor)
  );

// The sort a field of a node kind holds, following the `is` chain of the kind.
export function fieldSort(kind, field) {
  let current = kind;
  const seen = new Set();
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const entry = ontology().get(current);
    if (!entry) {
      return undefined;
    }
    if (firstValues(entry, 'carries').includes(field)) {
      return firstValues(entry, field)[0];
    }
    current = firstValues(entry, 'is')[0];
  }
  return undefined;
}

// All fields a node kind carries, including the inherited ones.
export function fieldsOf(kind) {
  const fields = [];
  let current = kind;
  const seen = new Set();
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const entry = ontology().get(current);
    if (!entry) {
      break;
    }
    fields.push(...firstValues(entry, 'carries'));
    current = firstValues(entry, 'is')[0];
  }
  return fields;
}

// The problems of the ontology: an empty list when every term is formally
// defined. Each rule is checked for every entry so one run reports them all.
export function validateOntology() {
  const terms = ontology();
  const problems = [];
  const report = (entry, text) => problems.push(`${entry.id}: ${text}`);
  const defined = (entry, term, role) => {
    if (!terms.has(term)) {
      report(entry, `${role} ${term} is not defined`);
      return false;
    }
    return true;
  };
  const relationOf = (key) => terms.has(key) && reaches(key, 'relation');
  for (const entry of terms.values()) {
    checkParent(entry, report, defined);
    checkMultiplicity(entry, report);
    const node = reaches(entry.id, 'node');
    const inherited = fieldsOf(entry.id);
    for (const { key, values } of entry.keys) {
      if (key === 'gloss') {
        if (values.length !== 1) {
          report(entry, 'gloss holds one quoted text');
        }
        continue;
      }
      const field = node && inherited.includes(key);
      if (!field && !relationOf(key)) {
        report(entry, `key ${key} is neither a relation nor a carried field`);
        continue;
      }
      if (key === 'binding' && !field) {
        if (
          !reaches(entry.id, 'library-member') ||
          values.length < 2 ||
          !member('binding-forms', `bind-${values[0]}`)
        ) {
          report(
            entry,
            'binding needs a source form and spelling on a library member'
          );
        }
        for (const language of values.slice(2)) {
          if (!member('binding-languages', language)) {
            report(entry, `binding language ${language} is not defined`);
          }
        }
        continue;
      }
      checkValues(entry, key, values, field, report, defined);
    }
    checkCarried(entry, node, report);
    checkRelations(entry, report, defined);
  }
  return problems;
}

function checkMultiplicity(entry, report) {
  const seen = new Set();
  for (const { key, values } of entry.keys) {
    if (!values.length) {
      report(entry, `empty ${key}`);
    }
    const repeats =
      key === 'binding' ? values.length > 1 : ['with', 'without'].includes(key);
    if (seen.has(key) && !repeats) {
      report(entry, `duplicate ${key}`);
    }
    seen.add(key);
  }
}

// Every term has exactly one parent, and reaches `concept` through it.
function checkParent(entry, report, defined) {
  const parents = valuesOf(entry, 'is');
  if (parents.length !== 1 || parents[0].length !== 1) {
    report(entry, 'needs exactly one is');
  } else if (
    defined(entry, parents[0][0], 'parent') &&
    (entry.id === 'concept'
      ? parents[0][0] !== 'concept'
      : !reaches(entry.id, 'concept'))
  ) {
    report(entry, 'does not reach concept');
  }
}

// The values of one key: defined terms, and sorts when the key is a field.
function checkValues(entry, key, values, field, report, defined) {
  if (field && values.length !== 1) {
    report(entry, `field ${key} holds exactly one sort`);
  }
  if (['carries', 'with', 'without'].includes(key)) {
    return; // field names; checked by checkRelations
  }
  for (const value of values) {
    if (
      defined(entry, value, `value of ${key}`) &&
      field &&
      !member('field-sorts', value)
    ) {
      report(entry, `field ${key} holds ${value}, which is not a sort`);
    }
  }
}

// A node carries fields, and gives each carried field its sort.
function checkCarried(entry, node, report) {
  for (const field of firstValues(entry, 'carries')) {
    if (!node) {
      report(entry, 'carries fields but is not a node');
    } else if (valuesOf(entry, field).length !== 1) {
      report(entry, `carries ${field} without its sort`);
    }
  }
}

// The rules for the relations beyond `is`, `carries` and the fields.
function checkRanges(entry, report) {
  for (const { key, values } of entry.keys) {
    const relation = ontology().get(key);
    const range = relation && firstValues(relation, 'range')[0];
    if (range && definitions.has(range)) {
      for (const value of values) {
        if (!member(range, value)) {
          report(entry, `${key} ${value} is outside ${range}`);
        }
      }
    }
  }
  for (const range of valuesOf(entry, 'range')) {
    if (
      range.length !== 1 ||
      !definitions.has(range[0]) ||
      !reaches(entry.id, 'relation')
    ) {
      report(entry, 'range requires one defined concept set on a relation');
    }
  }
}
function checkRelations(entry, report, defined) {
  checkRanges(entry, report);
  const nodes = firstValues(entry, 'means').filter((term) =>
    reaches(term, 'node')
  );
  const carriedByMeans = (field) =>
    nodes.some((kind) => fieldsOf(kind).includes(field));
  for (const values of valuesOf(entry, 'with')) {
    const [field, condition] = values;
    if (values.length === 1 && nodes.length && reaches(field, 'shape')) {
      continue;
    }
    if (values.length !== 2 || !carriedByMeans(field)) {
      report(entry, 'with names a node shape or a field and one condition');
    } else if (
      defined(entry, condition, 'with condition') &&
      !['type', 'node', 'shape'].some((root) => reaches(condition, root))
    ) {
      report(entry, `with ${condition} is not a type, a node or a shape`);
    }
  }
  for (const values of valuesOf(entry, 'without')) {
    if (values.length !== 1 || !carriedByMeans(values[0])) {
      report(entry, 'without names one field of a means node');
    }
  }
  if (valuesOf(entry, 'operands').length && !reaches(entry.id, 'operator')) {
    report(entry, 'has operands but is not an operator');
  }
}

let libraryMembers;

function members() {
  libraryMembers ??= new Map(
    termsUnder('library-member').map((term) => {
      const entry = ontology().get(term);
      return [
        term,
        {
          meanings: firstValues(entry, 'means'),
          bindings: valuesOf(entry, 'binding'),
        },
      ];
    })
  );
  return libraryMembers;
}

// Source spellings of a library operation. Passing no language collects
// the spellings used by existing readers that share a parsing rule.
export function librarySpellings(term, form, language) {
  return (members().get(term)?.bindings ?? []).flatMap(
    ([kind, word, ...languages]) =>
      kind === form &&
      (language === undefined ||
        !languages.length ||
        languages.includes(language))
        ? [word]
        : []
  );
}

export const commonLibraryMember = (operation) =>
  librarySpellings(`library-${operation}`, 'common-call').includes(operation);

let libraryNamespaces;
function isLibraryMember(word) {
  libraryNamespaces ??= new Set(
    [...members().values()].flatMap(({ bindings }) =>
      bindings
        .filter(
          ([kind, spelling]) =>
            ['call', 'format', 'wrapper'].includes(kind) &&
            shapes.dotted(spelling) &&
            headOf(spelling)
        )
        .map(([, spelling]) => headOf(spelling))
    )
  );
  return libraryNamespaces.has(headOf(word));
}

// --- Terms a program uses ----------------------------------------------

const typeFields = ['type', 'returnType', 'castType'];

// The head of a dotted word: `stack` of `stack.push`.
const headOf = (word) => word.split(/\.|::/)[0];

function hasRawRecordReferences(program) {
  if (!program.definitions?.length) {
    return false;
  }
  const names = new Set(program.definitions.map(({ name }) => name));
  let found = false;
  walk(program, ({ kind, name, callee }) => {
    const reference =
      kind === 'Name'
        ? name
        : kind === 'Call'
          ? callee?.replace(/^new /, '')
          : undefined;
    found ||= typeof reference === 'string' && names.has(headOf(reference));
  });
  return found;
}

function referencesFileScope(tree, names, locals) {
  if (Array.isArray(tree)) {
    return tree.some((item) => referencesFileScope(item, names, locals));
  }
  if (!tree?.kind) {
    return false;
  }
  const { kind, name, variable } = tree;
  if (
    ['Assignment', 'IndexAssignment', 'Name'].includes(kind) &&
    names.has(name) &&
    !locals.has(name)
  ) {
    return true;
  }
  if (kind === 'ForEach') {
    return (
      referencesFileScope(tree.array, names, locals) ||
      referencesFileScope(tree.body, names, new Set([...locals, variable]))
    );
  }
  const scope = ['Block', 'CountingLoop'].includes(kind)
    ? new Set(locals)
    : locals;
  if (kind === 'CountingLoop') {
    scope.add(variable);
  }
  const found = Object.values(tree).some((item) =>
    referencesFileScope(item, names, scope)
  );
  if (kind === 'Declaration') {
    locals.add(name);
  }
  return found;
}

function hasFileScopeReferences({ main, functions }) {
  const fileNames = new Set(
    main?.statements
      ?.filter(
        ({ kind, cppFileOrder }) =>
          kind === 'Declaration' && Number.isInteger(cppFileOrder)
      )
      .map(({ name }) => name)
  );
  return (
    fileNames.size > 0 &&
    functions?.some(({ parameters, body }) =>
      referencesFileScope(
        body,
        fileNames,
        new Set(parameters?.map(({ name }) => name))
      )
    )
  );
}

// Shapes of nodes and fields in the typed program.
const isNumericArray = (type) => type === 'array' || type === 'array<real>';

function mutatesArrayParameter({ name, passing }, body) {
  return (
    passing === 'mutable-reference' ||
    containsNode(
      body,
      (item) =>
        (item.kind === 'IndexAssignment' && item.name === name) ||
        (item.kind === 'ArrayAppend' && item.array.name === name)
    )
  );
}

function hasMutatedArrayParameter({ parameters = [], body }) {
  return parameters.some(
    (p) => isNumericArray(p.type) && mutatesArrayParameter(p, body)
  );
}

function hasNumericArrayParameterLength({ parameters = [], body }) {
  const arrays = new Set(
    parameters
      .filter(({ type }) => isNumericArray(type))
      .map(({ name }) => name)
  );
  let found = false;
  if (arrays.size) {
    walk(body, (node) => {
      found ||= node.kind === 'Length' && arrays.has(node.array?.name);
    });
  }
  return found;
}

function numericSlice(type) {
  return /^source:&\s*(?:mut\s*)?\[\s*(?:[ui](?:8|16|32|64|128|size)|f(?:32|64))\s*\]$/u.test(
    type
  );
}

// Rust-family socket parameters acquire a borrow during lowering, before
// the scalar shape check. Retain the same handle restrictions on both forms.
function scalarInput(parameter, body, arrays, contracted) {
  const slice = contracted && numericSlice(parameter.type);
  if (arrays && (parameter.type === 'array<text>' || slice)) {
    return !mutatesArrayParameter(parameter, body);
  }
  if (parameter.type === 'array') {
    return !containsNode(
      body,
      (item) => item.kind === 'IndexAssignment' && item.name === parameter.name
    );
  }
  return (
    member('scalar-input-types', parameter.type) ||
    [
      'source:&common_library::TcpStream',
      'source:&common_library::TcpListener',
    ].includes(parameter.type)
  );
}
function beyondRoutine(node, arrays, contracts) {
  const params = contracts?.routines.find(
    (item) => item.name === node.name
  )?.typeParameters;
  const generic = (type) =>
    params?.some(({ name }) => type === `source:${name}`);
  const result = node.returnType;
  const supported =
    member('scalar-result-types', result) ||
    (arrays && isNumericArray(result)) ||
    (contracts && (numericSlice(result) || generic(result)));
  return (
    !supported ||
    node.parameters.some(
      (p) =>
        !(arrays && isNumericArray(p.type)) &&
        !generic(p.type) &&
        !scalarInput(p, node.body, arrays, Boolean(contracts))
    )
  );
}

function beyondScalar(node, arrays = false, contracts) {
  if (arrays && node.kind === 'ArrayAppend') {
    return false;
  }
  if (!member('scalar-nodes', node.kind)) {
    return true;
  }
  if (member('value-statements', node.kind)) {
    return !node.value;
  }
  return node.kind === 'Function' && beyondRoutine(node, arrays, contracts);
}
function singleAction(block) {
  if (block?.kind === 'If') {
    return true;
  }
  return (
    block?.kind === 'Block' &&
    block.statements.length === 1 &&
    ['Print', 'CountingLoop', 'If'].includes(block.statements[0].kind)
  );
}
function beyondNaturalOperators(node) {
  const type = ['and', 'or'].includes(node.operator) ? 'boolean' : 'integer';
  return (
    !member('natural-equation-operators', node.operator) ||
    (['divide', 'remainder'].includes(node.operator) &&
      !(node.right.kind === 'Number' && node.right.value > 0)) ||
    node.left.type !== type ||
    node.right.type !== type
  );
}
function beyondEquations(node) {
  if (
    node.type === 'real' ||
    node.returnType === 'real' ||
    member('non-equational-nodes', node.kind)
  ) {
    return true;
  }
  switch (node.kind) {
    case 'Number':
      return node.value < 0;
    case 'Binary':
      return beyondNaturalOperators(node);
    case 'If':
      return !singleAction(node.then) || !singleAction(node.otherwise);
    case 'CountingLoop':
      return node.step !== undefined || !singleAction(node.body);
    case 'Function': {
      const body = node.body.statements.filter(
        (s) => !member('trivia', s.kind)
      );
      return body.length !== 1 || body[0].kind !== 'Return';
    }
    default:
      return false;
  }
}
function containsNode(program, test) {
  let found = false;
  walk(program, (node) => {
    found ||= test(node);
  });
  return found;
}

const shapes = {
  nonempty: (value) => Array.isArray(value) && value.length > 0,
  'beyond-array-functions': (program) =>
    containsNode(program, (node) => beyondScalar(node, true, program.rattle)),
  'beyond-scalar-functions': (program) => containsNode(program, beyondScalar),
  'nonlocal-branch-effect': ({ main }) =>
    main && containsNode(main, (item) => item.kind === 'Return'),
  'beyond-natural-equations': (program) =>
    containsNode(program, beyondEquations),
  'non-selection-program': ({ functions, main }) => {
    const statements =
      main?.statements?.filter(
        ({ kind }) => kind !== 'Comment' && kind !== 'Blank'
      ) ?? [];
    return Boolean(
      functions?.length ||
      (!statements.every(isSqlSelection) && !statements.every(isSqlOutput))
    );
  },
  deferred: (value) => value === false,
  'invalid-c-entry-signature': (parameters) =>
    Array.isArray(parameters) &&
    parameters.length > 0 &&
    (parameters.length !== 2 ||
      parameters[0]?.type !== 'integer' ||
      parameters[1]?.type !== 'array<text>'),
  'has-numeric-array-parameter': (parameters) =>
    Array.isArray(parameters) &&
    parameters.some(({ type }) => isNumericArray(type)),
  'incompatible-array-append': ({ array, value }) =>
    array.type === 'array<text>'
      ? value.type !== 'text'
      : !isNumericArray(array.type) ||
        !(
          value.type === 'integer' ||
          (array.type === 'array<real>' && value.type === 'real')
        ),
  'has-mutated-array-parameter': hasMutatedArrayParameter,
  'has-numeric-array-parameter-length': hasNumericArrayParameterLength,
  'duplicate-record-names': (definitions) =>
    Array.isArray(definitions) &&
    new Set(definitions.map(({ name }) => name)).size !== definitions.length,
  'raw-record-references': hasRawRecordReferences,
  'short-row-projection': (projection) =>
    projection?.kind === 'ArrayLiteral' && projection.elements.length < 2,
  'non-scalar-row-projection': ({ projection, variable }) =>
    projection?.kind === 'ArrayLiteral' &&
    projection.elements.some(
      (value) =>
        value.kind === 'ArrayLiteral' ||
        (value.kind === 'Name' && value.name === variable)
    ),
  'scoped-using': ({ statements }) =>
    statements?.some(
      ({ kind, text }) => kind === 'Import' && /^using\s/u.test(text)
    ),
  enabled: (value) => value === true,
  'explicit-step': (value) => typeof value?.kind === 'string',
  'file-scope-reference': hasFileScopeReferences,
  'library-binding': (word) => members().has(word),
  'contains-nul': (value) => typeof value === 'string' && value.includes('\0'),
  dotted: (word) => typeof word === 'string' && /\.|::/.test(word),
  'member-of-declared': (word, declared) =>
    shapes.dotted(word) &&
    (declared.has(headOf(word)) || isLibraryMember(word)),
};

// The fields whose words a program declares as names of values, with the
// field holding the type of the value.
const declaringFields = {
  Declaration: ['name', 'type'],
  Parameter: ['name', 'type'],
  CountingLoop: ['variable'],
  ForEach: ['variable', 'type'],
  Catch: ['name', 'type'],
};

// A declaration whose type the meta language owns (not kept from the source).
const metaTyped = (node, field) =>
  field === undefined ||
  (typeof node[field] === 'string' && !node[field].startsWith('source:'));

// The names a program declares with a meta type, less the range variables
// of its queries, whose items have no settled type.
function declaredNames(nodes) {
  const declared = new Set();
  const ranging = new Set();
  for (const node of nodes) {
    const [nameField, typeField] = declaringFields[node.kind] ?? [];
    if (typeof node[nameField] === 'string' && metaTyped(node, typeField)) {
      declared.add(node[nameField]);
    }
    if (node.kind === 'Query' && typeof node.variable === 'string') {
      ranging.add(node.variable);
    }
  }
  return new Set([...declared].filter((name) => !ranging.has(name)));
}

// Whether a node satisfies one `with` refinement: the field yields the type
// or its word has the shape.
function satisfies(node, { field, condition, shape }, declared) {
  const held = field === undefined ? node : node[field];
  if (shape) {
    return shapes[condition]?.(held, declared) ?? false;
  }
  if (typeof held === 'string') {
    return held === condition;
  }
  return held?.kind === condition || held?.type === condition;
}

const empty = (value) => value === undefined || value === null || value === '';

let rules;

// Every capability as a rule over one node, read from its entry once: the
// kinds it means, its `with` refinements (with whether the condition is a
// shape), the fields it is `without`, and the terms whose presence evidences
// it. Reading the entries for every node of every program made the support
// check cost more than the translation itself.
function capabilityRules() {
  if (!rules) {
    rules = termsUnder('capability')
      .filter((term) => !reaches(term, 'source-capability'))
      .map((term) => {
        const entry = ontology().get(term);
        const means = firstValues(entry, 'means');
        return {
          term,
          kinds: means,
          refinements: valuesOf(entry, 'with').map(([name, condition]) => ({
            field: condition === undefined ? undefined : name,
            condition: condition ?? name,
            shape: reaches(condition ?? name, 'shape'),
          })),
          exclusions: valuesOf(entry, 'without').map(([field]) => field),
          evidence: means.filter((meant) => !reaches(meant, 'node')),
        };
      });
  }
  return rules;
}

// The capabilities (derived concepts) a node evidences.
function capabilitiesOf(node, present, declared) {
  const found = [];
  for (const rule of capabilityRules()) {
    const byKind =
      rule.kinds.includes(node.kind) &&
      matchesRefinements(node, rule, declared);
    const byTerm = rule.evidence.some((term) => present.has(term));
    if (byKind || byTerm) {
      found.push([rule.term, byKind]);
    }
  }
  return found;
}

function matchesRefinements(node, rule, declared) {
  const refinements = rule.refinements.filter(
    ({ field }) => field === undefined || node[field] !== undefined
  );
  return (
    (!rule.refinements.length || refinements.length) &&
    refinements.every((refinement) => satisfies(node, refinement, declared)) &&
    rule.exclusions.every((field) => empty(node[field]))
  );
}

const isNode = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// The terms of the ontology a typed meta program uses: its node kinds, its
// operators, the types its nodes carry, and the capabilities derived from
// them. Terms the ontology does not define are returned too, so a test can
// find the vocabulary the engines grow without defining it.
export function termsOf(meta) {
  return evidenceOf(meta).present;
}

let memberTermsByKind;
const outputTerms = {
  Print: ['library-print', 'library-print-line'],
  PrintError: ['library-print-error', 'library-print-error-line'],
};
function libraryTerms(node) {
  if (Object.hasOwn(outputTerms, node.kind)) {
    return [outputTerms[node.kind][Number(Boolean(node.newline))]];
  }
  if (node.kind === 'CStringOperation') {
    return [node.operation];
  }
  if (node.kind === 'CollectionCall') {
    return [`library-${node.operation}`];
  }
  if (node.kind === 'PropertyAssignment') {
    return node.library ? [node.library] : [];
  }
  if (node.kind === 'Question') {
    const term = `library-question-${node.aspect}`;
    return members().has(term) ? [term] : [];
  }
  if (!memberTermsByKind) {
    memberTermsByKind = new Map();
    for (const [member, { meanings }] of members()) {
      for (const kind of meanings) {
        const terms = memberTermsByKind.get(kind) ?? [];
        terms.push(member);
        memberTermsByKind.set(kind, terms);
      }
    }
  }
  return (
    memberTermsByKind.get(node.kind === 'Binary' ? node.operator : node.kind) ??
    []
  );
}

function computedMember(node, declared) {
  // The parser keeps a computed receiver as a node. Its member spelling is
  // still useful, even if the full receiver cannot be written as one word.
  switch (node.kind) {
    case 'Call':
      return (
        node.callee?.startsWith('.') &&
        spelling(node.arguments?.[0], node.callee)
      );
    case 'Method':
      return spelling(node.receiver, `.${node.name}`);
    case 'PropertyAssignment':
      return spelling(node.object, `.${node.property}`);
    default:
      return undefined;
  }

  function spelling(receiver, member) {
    if (!receiver) {
      return undefined;
    }
    const name = receiver.name ?? '';
    const type = receiver.type;
    const typed =
      type && !['object', 'any'].includes(type) && !type.startsWith('source:');
    return typed || declared.has(name) || isLibraryMember(name)
      ? `${name}${member}`
      : undefined;
  }
}

function unresolvedMember(node, declared) {
  if (node.library) {
    return undefined;
  }
  if (node.unresolvedMember) {
    return node.unresolvedMember;
  }
  const word = node.kind === 'Name' ? node.name : node.callee;
  if (
    ['Name', 'Call'].includes(node.kind) &&
    shapes['member-of-declared'](word, declared)
  ) {
    return node.sourceMember ?? word;
  }
  return computedMember(node, declared);
}

function evidenceOf(meta) {
  const present = new Set();
  const nodes = [];
  const addType = (type) => {
    const callable = functionSignature(type);
    if (callable) {
      present.add('function');
      callable.parameters.forEach(addType);
      addType(callable.result);
    } else {
      present.add(type);
    }
  };
  walk(meta, (node) => {
    if (!isNode(node) || typeof node.kind !== 'string') {
      return;
    }
    nodes.push(node);
    present.add(node.kind);
    for (const term of libraryTerms(node)) {
      present.add(term);
    }
    if (['Binary', 'Unary'].includes(node.kind)) {
      present.add(node.operator);
    }
    for (const field of typeFields) {
      if (typeof node[field] === 'string') {
        addType(node[field]);
      }
    }
  });
  const declared = declaredNames(nodes);
  const memberSpellings = new Map();
  const addSpelling = (term, spelling) => {
    const spellings = memberSpellings.get(term) ?? new Set();
    spellings.add(spelling);
    memberSpellings.set(term, spellings);
  };
  for (const node of nodes) {
    const member = unresolvedMember(node, declared);
    if (member) {
      addSpelling('unknown-member', member);
      present.add('unknown-member');
    }
    for (const [capability, byKind] of capabilitiesOf(
      node,
      present,
      declared
    )) {
      present.add(capability);
      if (byKind && node.sourceMember) {
        addSpelling(capability, node.sourceMember);
      }
    }
  }
  return { present, memberSpellings };
}

// --- Declared support ----------------------------------------------------

let declared;

// The support declarations: capability -> target or group -> reason.
export function supportDeclarations() {
  if (!declared) {
    declared = new Map();
    for (const entry of entriesOf(sourceOf('support.lino'), 'support')) {
      const targets = new Map();
      for (const { key, values } of entry.keys) {
        targets.set(key, values.join(' '));
      }
      declared.set(entry.id, targets);
    }
  }
  return declared;
}

// The groups a target may belong to; the translator supplies the members.
const groups = { all: () => true };

// Formal lowerings share the translator's registered target predicate
// without pulling the natural grammar catalog into the formal bundle.
export const isNaturalTarget = (target) =>
  groups['writer-natural']?.(target) ?? false;

export function defineSupportGroup(name, members) {
  groups[name] =
    typeof members === 'function'
      ? members
      : (target) => members.includes(target);
}

// The ways of a translation a declaration may name besides a target or a
// group: the common library route replaces every print with library calls.
export const supportWays = ['common-library'];

// The declarations that apply to a translation: those of the target and of
// the groups holding it, unless the target writes back what was read from
// it (`readBack`), and those of the ways the translation takes.
const applies = (key, target, { readBack = false, ways = [] }) =>
  ways.includes(key) ||
  (ways.length === 0 && key.startsWith('writer-') && groups[key]?.(target)) ||
  (!readBack && (key === target || groups[key]?.(target)));

// The reason a declaration declines a capability for a translation, or
// undefined. The target's own declaration wins over a group's.
export function unsupportedReason(capability, target, route = {}) {
  const targets = supportDeclarations().get(capability);
  if (!targets) {
    return undefined;
  }
  if (!route.readBack && targets.has(target)) {
    return targets.get(target);
  }
  for (const [key, reason] of targets) {
    if (applies(key, target, route)) {
      return reason;
    }
  }
  return undefined;
}

function sqliteScriptCapabilities(meta, target, route, present) {
  if (
    target !== 'sql' ||
    route.ways?.length ||
    !present.has('non-query-program')
  ) {
    return [];
  }
  if (planRegexQuery(meta, target)) {
    return ['non-query-program'];
  }
  const recursive = planRecursion(meta);
  if (recursive) {
    return recursive.capabilities;
  }
  if (
    [
      'standard-input',
      'file-io',
      'file-append',
      'file-lines',
      'filesystem',
      'process-arguments',
      'text-indexing',
      'text-substring',
      'text-comparison',
      'text-length',
      'text-utf16-length',
    ].some((term) => present.has(term)) &&
    planStream(meta)
  ) {
    return [
      'random-below',
      'non-query-program',
      'standard-input',
      'filesystem',
      'process-arguments',
      'file-io',
      'file-append',
      'file-lines',
      'text-comparison',
      'text-indexing',
      'text-substring',
      'text-length',
      'text-utf16-length',
    ];
  }
  if (planActions(meta)) {
    return [
      'non-query-program',
      'common-collections',
      'file-io',
      'file-lines',
      'text-character-iteration',
      'absolute-value',
      'text-comparison',
      'text-substring',
      'text-length',
      'text-utf16-length',
    ];
  }
  if (planFileOperations(meta)) {
    return ['non-query-program', 'file-bytes'];
  }
  if (planDrawLoop(meta) || planLookup(meta)) {
    return ['non-query-program', 'random-below'];
  }
  const recurrence = [
    planSqliteRecurrences,
    planSqliteCountedOutput,
    planSqlitePeriodicOutput,
    planSqliteProjection,
    planIndexedArray,
    planIntegerList,
    planRepetitions,
    planIntegerFlow,
  ].some((plan) => plan(meta));
  return recurrence ? ['non-query-program', 'absolute-value'] : [];
}

function conditionalCapabilities(meta, target, present) {
  if (
    present.has('function-value') &&
    ((['c', 'objc'].includes(target) && onlyConditionalValues(meta)) ||
      (['c', 'objc', 'ada', 'pascal', 'zig', 'bash', 'gml', 'fortran'].includes(
        target
      ) &&
        onlyFunctionArguments(
          meta,
          ['objc', 'fortran', 'bash', 'gml'].includes(target)
        )))
  ) {
    return ['function-value'];
  }
  if (
    target === 'python' &&
    present.has('statement-closure') &&
    onlyConditionalClosures(meta)
  ) {
    return ['statement-closure'];
  }
  return [];
}

function nativeNamespace(meta, target, memberSpellings) {
  // Adding a binding such as std::abs makes std a recognized namespace.
  // A C++ writer can still spell its other native names when fromMeta has
  // no source id. Keep explicit binding failures and mixed receivers.
  const unknown = memberSpellings.get('unknown-member');
  return (
    target === 'cpp' &&
    unknown?.size &&
    [...unknown].every((name) => name.startsWith('std::')) &&
    !containsNode(meta, (item) => Boolean(item.unresolvedMember))
  );
}

// The capabilities a program needs that a translation does not support, by
// name, so both engines refuse with the same first one.
function csharpMemberCollision(meta) {
  return meta.definitions?.some(
    ({ kind, name, fields, methods }) =>
      kind === 'ClassDefinition' &&
      [...fields, ...methods].some((member) => member.name === name)
  );
}

function arithmeticCapabilities(meta, target, route, supported) {
  if (
    ['bash', 'sql'].includes(target) &&
    !route.ways?.length &&
    (planReduction(meta) || (target === 'bash' && bashArithmetic(meta)))
  ) {
    supported.push(target === 'sql' ? 'non-query-program' : 'real-number');
  }
}

export function unsupportedConcepts(meta, target, route = {}) {
  const found = [];
  const { present, memberSpellings } = evidenceOf(meta);
  const supported = sqliteScriptCapabilities(meta, target, route, present);
  if (present.has('query') && mapSelections(meta, target)) {
    supported.push('query', 'deferred-query');
  }
  supported.push(...scalarSelectionCapabilities(meta, target, present));
  if (!route.ways?.length && agdaPlan(meta, target)) {
    supported.push(...agdaCapabilities);
  }
  if (nativeNamespace(meta, target, memberSpellings)) {
    supported.push('unknown-member');
  }
  arithmeticCapabilities(meta, target, route, supported);
  supported.push(...conditionalCapabilities(meta, target, present));
  for (const term of present) {
    if (supported.includes(term)) {
      continue;
    }
    const reason =
      term === 'object-methods' &&
      target.split('@')[0] === 'csharp' &&
      csharpMemberCollision(meta)
        ? 'C# fields and methods cannot share the name of their enclosing class'
        : unsupportedReason(term, target, route);
    if (reason !== undefined) {
      const spellings = memberSpellings.get(term);
      const detail = spellings
        ? `${reason}: ${[...spellings]
            .sort()
            .map((member) => JSON.stringify(member))
            .join(', ')}`
        : reason;
      found.push({ concept: term, reason: detail });
    }
  }
  return found.sort((a, b) => (a.concept < b.concept ? -1 : 1));
}

// Refuse a program a translation cannot write faithfully.
export function requireConceptSupport(meta, target, route = {}) {
  const [first] = unsupportedConcepts(meta, target, route);
  if (first) {
    throw new Error(
      `${target} does not support ${first.concept}: ${first.reason}`
    );
  }
}

// The problems of the support declarations against the ontology and the
// known targets.
export function validateSupport(targets) {
  const problems = [];
  for (const [capability, entries] of supportDeclarations()) {
    if (!ontology().has(capability) || !reaches(capability, 'capability')) {
      problems.push(`${capability} is not a capability of the ontology`);
    }
    for (const [target, reason] of entries) {
      if (
        !groups[target] &&
        !supportWays.includes(target) &&
        !targets.includes(target)
      ) {
        problems.push(
          `${capability}: ${target} is not a target, a group or a way`
        );
      }
      if (!reason) {
        problems.push(`${capability}: ${target} needs a reason`);
      }
    }
  }
  return problems;
}
