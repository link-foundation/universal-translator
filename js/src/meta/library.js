// The standard library of the meta language.
//
// Writing a line of text or asking for the length of an array is no part
// of the meta language itself: it is a call to a procedure that every
// target provides under its own name (console.log, print, puts, printf,
// System.out.println, len, .length, ...). The general form of such a
// statement is a call:
//
//   Evaluate { expression: Call { callee: 'print-line', library: 'standard',
//                                 arguments: [value] } }
//
// The translator works on the specialised concepts (Print, Length), whose
// fields the emitters and the context rules know; `generalize` writes a
// tree in the general form and `specialize` reads it back, so a meta
// program written with plain calls to the standard library translates to
// every language. The Rust twin is rust/src/meta/library.rs.

import { fieldSort, ontology, reaches, termsUnder } from './ontology.js';
import { collectionOperations } from './collections.js';
import { node } from './tree.js';
import { retainLayout } from './source-layout.js';
import { inheritOrigin } from '../translation/source-origins.js';

export const standardLibrary = 'standard';

// Procedure name -> the concept it stands for.
export const standardProcedures = {
  'print-line': {
    concept: 'Print',
    parameters: ['value'],
    fields: { newline: true },
    statement: true,
  },
  print: {
    concept: 'Print',
    parameters: ['value'],
    fields: { newline: false },
    statement: true,
  },
  length: { concept: 'Length', parameters: ['array'], returns: 'integer' },
  'print-error-line': {
    concept: 'PrintError',
    parameters: ['value'],
    fields: { newline: true },
    statement: true,
  },
  'print-error': {
    concept: 'PrintError',
    parameters: ['value'],
    fields: { newline: false },
    statement: true,
  },
};
const statements = Object.entries(standardProcedures).filter(
  ([, procedure]) => procedure.statement
);

// Members with positional arguments have no target-specific field mapping.
// Index declared signatures once. When a concept describes several operations
// its operation field selects the individual library member.
let operations;
function signatures() {
  if (!operations) {
    const concepts = new Map();
    const procedures = new Map();
    for (const member of termsUnder('library-member')) {
      const signature = operation(member);
      if (signature) {
        if (!signature.operation) {
          concepts.set(signature.kind, signature);
        }
        procedures.set(signature.name, signature);
      }
    }
    operations = { concepts, procedures };
  }
  return operations;
}

function operation(member) {
  const meaning = ontology()
    .get(member)
    .keys.find(({ key }) => key === 'means')?.values;
  const kind = meaning?.[0];
  if (
    !member.startsWith('library-') ||
    meaning?.length !== 1 ||
    fieldSort(kind, 'arguments') !== 'expressions' ||
    !reaches(kind, 'expression')
  ) {
    return undefined;
  }
  const name = member.slice('library-'.length);
  if (fieldSort(kind, 'operation') === 'word') {
    const signature = collectionOperations.get(name);
    return signature && { kind, name, operation: name, arity: signature.arity };
  }
  const types = ontology()
    .get(kind)
    .keys.find(({ key }) => key === 'signatureParameters')?.values;
  if (!types && !reaches(kind, 'IOOperation')) {
    return undefined;
  }
  return {
    kind,
    name,
    arity: types?.length ?? 0,
  };
}

const isNode = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function mapTree(value, visit) {
  if (Array.isArray(value)) {
    return value.map((item) => mapTree(item, visit));
  }
  if (!isNode(value)) {
    return value;
  }
  const mapped = Object.fromEntries(
    Object.entries(value).map(([field, item]) => [
      field,
      field === 'layout' ? item : mapTree(item, visit),
    ])
  );
  inheritOrigin(mapped, value);
  return value.kind ? inheritOrigin(visit(mapped), value) : mapped;
}

// The fields of a node but its kind and the given ones.
const without = (tree, fields) =>
  Object.fromEntries(
    Object.entries(tree).filter(
      ([field]) => field !== 'kind' && !fields.includes(field)
    )
  );

const libraryCall = (callee, args, rest) =>
  node('Call', { ...rest, callee, library: standardLibrary, arguments: args });

function generalNode(tree) {
  const statement = statements.find(
    ([, procedure]) =>
      procedure.concept === tree.kind &&
      procedure.fields.newline === Boolean(tree.newline)
  );
  if (statement) {
    const [callee] = statement;
    return node('Evaluate', {
      ...without(tree, ['value', 'newline']),
      expression: inheritOrigin(libraryCall(callee, [tree.value], {}), tree),
    });
  }
  if (tree.kind === 'Length') {
    return libraryCall('length', [tree.array], without(tree, ['array']));
  }
  const signature = tree.operation
    ? signatures().procedures.get(tree.operation)
    : signatures().concepts.get(tree.kind);
  if (
    signature?.kind === tree.kind &&
    signature.operation === tree.operation &&
    Array.isArray(tree.arguments) &&
    tree.arguments.length === signature.arity
  ) {
    return libraryCall(
      signature.name,
      tree.arguments,
      without(tree, ['arguments', 'operation'])
    );
  }
  return tree;
}

// The procedure of the standard library a call names, when it takes the
// arguments the procedure needs.
function procedureOf(call) {
  if (call?.kind !== 'Call' || call.library !== standardLibrary) {
    return undefined;
  }
  if (!Object.hasOwn(standardProcedures, call.callee)) {
    return undefined;
  }
  const procedure = standardProcedures[call.callee];
  return procedure?.parameters.length === (call.arguments ?? []).length
    ? procedure
    : undefined;
}

function concept(procedure, call, rest) {
  const fields = Object.fromEntries(
    procedure.parameters.map((parameter, at) => [parameter, call.arguments[at]])
  );
  return node(procedure.concept, { ...rest, ...fields, ...procedure.fields });
}

function specialNode(tree) {
  if (tree.kind === 'Evaluate') {
    const procedure = procedureOf(tree.expression);
    if (procedure?.statement) {
      return concept(procedure, tree.expression, without(tree, ['expression']));
    }
  }
  const procedure = procedureOf(tree);
  if (procedure && !procedure.statement) {
    const rest = without(tree, ['callee', 'library', 'arguments']);
    return concept(procedure, tree, rest);
  }
  if (tree.kind === 'Call' && tree.library === standardLibrary) {
    const signature = signatures().procedures.get(tree.callee);
    if (
      signature &&
      Array.isArray(tree.arguments) &&
      tree.arguments.length === signature.arity
    ) {
      const fields = without(tree, ['callee', 'library']);
      if (signature.operation) {
        fields.operation = signature.operation;
      }
      return node(signature.kind, fields);
    }
  }
  return tree;
}

// Concepts -> calls to the standard library.
export function generalize(tree) {
  const result = mapTree(tree, generalNode);
  const syntax = tree?.layout?.syntax;
  return syntax && !Object.hasOwn(result, 'layout')
    ? retainLayout(result, undefined, syntax.language, syntax)
    : result;
}

// Calls to the standard library -> concepts.
export const specialize = (tree) => mapTree(tree, specialNode);
