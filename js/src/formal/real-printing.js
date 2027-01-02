// A printed real is the shortest text that reads back as the same real, in
// every target. Where the target's own output prints seventeen digits, an
// exponent or six fixed decimals, the writer emits a routine that prints it,
// and the reader drops that routine again.
import { rewrite, walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import { isReal } from './numbers.js';
import { libraryEnd, topLevel } from './objpak-reader.js';
import routines from '../../../data/runtime/real-printing.json' with { type: 'json' };

// The name the routine has unless the program has a name like it.
const names = {
  fortran: 'real_text',
  pascal: 'RealText',
  ada: 'Real_Text',
  lean: 'realText',
  c: 'ut_real_text',
  cpp: 'ut_real_text',
  d: 'ut_real_text',
  r: 'ut_real_text',
  matlab: 'ut_real_text',
  gml: 'ut_real_text',
};
// A dialect may need its own printer even when it shares statement syntax.
const printerId = (syntax) =>
  Object.hasOwn(names, syntax.id) ? syntax.id : (syntax.family ?? syntax.id);
const binary64Name = 'ut_binary64';

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

// The routine in a source text: its comment line and its heading, at any
// indentation, with the name it has there.
function declarations(routine, name) {
  const [comment, heading] = routine.split('\n');
  const [before] = heading.split('$TEXT$');
  return new RegExp(
    `^[ \\t]*${escaped(comment)}\\r?\\n[ \\t]*${escaped(before)}(${name}[0-9]*)\\b`,
    'gmu'
  );
}

// Blank out each routine the writer emitted, so that the parser reads the
// program alone, and tell which names call it.
function runtimeSource(source, syntax, routine, name) {
  const bindings = [];
  const definitions = [];
  let masked = source;
  if (routine) {
    for (const match of source.matchAll(declarations(routine, name))) {
      if (!topLevel(source, match.index, syntax)) {
        continue;
      }
      const body = routine.replaceAll('$TEXT$', match[1]);
      let end = libraryEnd(source, match.index, body, syntax);
      if (end === undefined && syntax.id === 'ada') {
        // Earlier translations wrote the zero padding with a () aggregate.
        const previous = body.replace("[others => '0']", "(others => '0')");
        end = libraryEnd(source, match.index, previous, syntax);
      }
      if (end === undefined) {
        continue;
      }
      bindings.push(match[1]);
      definitions.push([match.index, end]);
      masked =
        masked.slice(0, match.index) +
        source
          .slice(match.index, end)
          .replace(/[^\r\n]/gu, (character) => ' '.repeat(character.length)) +
        masked.slice(end);
    }
  }
  return { source: masked, bindings, definitions };
}

export function realPrintingSource(source, syntax) {
  const id = printerId(syntax);
  return runtimeSource(source, syntax, routines[id], names[id]);
}

export function binary64Source(source, syntax) {
  const routine = syntax.id === 'd' ? routines['d-binary64'] : undefined;
  return runtimeSource(source, syntax, routine, binary64Name);
}

// The names of a program as one spelling: Fortran, Pascal and Ada do not
// tell a capital from a small letter.
const spelling = (syntax) => (name) =>
  syntax?.caseInsensitive ? name.toLowerCase() : name;

export function namesOf(program, spelled) {
  const used = new Set();
  const add = (name) => used.add(spelled(name.split('.')[0]));
  walk(program, (current) => {
    if (typeof current.name === 'string') {
      add(current.name);
    }
    if (typeof current.variable === 'string') {
      add(current.variable);
    }
    if (current.kind === 'Call') {
      add(current.callee);
    }
    if (current.kind === 'Lambda') {
      current.parameters.forEach(add);
    }
    if (current.kind === 'Function') {
      current.parameters.forEach((parameter) => add(parameter.name));
    }
  });
  return used;
}

export function recognizeBinary64(program) {
  const { binary64Bindings, ...rest } = program;
  if (!binary64Bindings?.length) {
    return program;
  }
  const bindings = new Set(binary64Bindings);
  const read = rewrite(rest, (current) =>
    current.kind === 'Call' &&
    bindings.has(current.callee) &&
    current.arguments.length === 1
      ? current.arguments[0]
      : current
  );
  const used = namesOf(read, (name) => name);
  if (binary64Bindings.some((name) => used.has(name))) {
    throw new Error('D binary64 routine is redefined or used as a value');
  }
  return read;
}

const plain = (name) => name.toLowerCase().replaceAll('_', '');

function unusedName(base, used) {
  let name = base;
  for (let count = 2; used.has(plain(name)); count += 1) {
    name = `${base}${count}`;
  }
  return name;
}

// `print *, real_text(ratio)` prints the real `ratio`: the routine is how the
// target spells the print, so the meta program holds the value alone.
export function recognizeRealPrinting(program, { from } = {}) {
  const { realPrintingBindings = [], ...rest } = program;
  if (!realPrintingBindings.length) {
    return program;
  }
  const syntax = languageSyntax(from);
  const spelled = spelling(syntax);
  const bindings = new Set(realPrintingBindings.map(spelled));
  const c = (syntax.family ?? syntax.id) === 'c';
  const unwrap = (value) => {
    const call = c
      ? value?.kind === 'Method' && value.name === 'text'
        ? value.receiver
        : undefined
      : value;
    return call?.kind === 'Call' &&
      bindings.has(spelled(call.callee)) &&
      call.arguments.length === 1
      ? call.arguments[0]
      : value;
  };
  // Pascal's WriteLn is still a call here; its arguments are what it prints.
  const printCalls = new Set(
    [
      ...(syntax.printCalls?.line ?? []),
      ...(syntax.printCalls?.text ?? []),
      ...(syntax.id === 'gml' ? ['string'] : []),
      ...(syntax.id === 'cpp' ? ['write_text'] : []),
    ].map(spelled)
  );
  const read = rewrite(rest, (current) => {
    if (current.kind === 'BuiltTextJoin') {
      return { ...current, parts: current.parts.map(unwrap) };
    }
    if (current.kind === 'Binary' && current.operator === 'concatenate') {
      return {
        ...current,
        left: unwrap(current.left),
        right: unwrap(current.right),
      };
    }
    if (current.kind === 'BuiltTextPart') {
      return { ...current, value: unwrap(current.value) };
    }
    if (current.kind === 'Print') {
      return { ...current, value: unwrap(current.value) };
    }
    if (current.kind === 'Interpolation') {
      return { ...current, parts: current.parts.map(unwrap) };
    }
    if (current.kind === 'Call' && printCalls.has(spelled(current.callee))) {
      return { ...current, arguments: current.arguments.map(unwrap) };
    }
    return current;
  });
  const used = namesOf(read, spelled);
  if ([...bindings].some((binding) => used.has(binding))) {
    throw new Error(
      'Real printing routine is redefined or used outside a printed text'
    );
  }
  return read;
}

export const withRealPrinting = (Base) =>
  class extends Base {
    // The routine gets a name no name of the program is written as: a target
    // spells `realText` in its own convention (real_text, Real_Text), so the
    // names are compared without their capitals and underscores.
    nameRealPrinter(program) {
      const base = names[printerId(this.syntax)];
      if (!base) {
        return;
      }
      const used = namesOf(program, plain);
      this.realPrinter = unusedName(base, used);
      if (this.id === 'd') {
        this.binary64Name = unusedName(binary64Name, used);
      }
    }

    program(program) {
      this.nameRealPrinter(program);
      return super.program(program);
    }

    // A printed value as the target writes it: a real goes through the routine.
    printed(part, parent = 0) {
      if (!names[printerId(this.syntax)] || !isReal(part)) {
        return this.expression(part, parent);
      }
      this.uses.add('real-printing');
      if (this.id === 'cpp') {
        this.uses.add('charconv');
        this.uses.add('cmath');
        this.uses.add('string');
      } else if (this.id === 'c') {
        this.uses.add('math.h');
        this.uses.add('stdlib.h');
        this.uses.add('string.h');
      }
      const name = this.realPrinter ?? names[printerId(this.syntax)];
      if (this.id === 'lean') {
        return this.application(name, [part], parent);
      }
      const written = this.expression(part);
      if (this.id === 'c') {
        return `${name}(${written}).text`;
      }
      return this.id === 'ada' ? `${name} (${written})` : `${name}(${written})`;
    }

    // The lines of the routine, when a real is printed.
    realPrinterLines() {
      if (!this.uses.has('real-printing')) {
        return [];
      }
      return routines[printerId(this.syntax)]
        .replaceAll('$TEXT$', this.realPrinter ?? names[printerId(this.syntax)])
        .trimEnd()
        .split('\n');
    }

    materializeBinary64(operand) {
      this.uses.add('d-binary64');
      return `${this.binary64Name ?? binary64Name}(${this.expression(operand)})`;
    }

    // These targets define a routine before the functions that call it.
    prelude(program) {
      const lines = super.prelude(program);
      if (this.uses.has('d-binary64')) {
        lines.push(
          ...routines['d-binary64']
            .replaceAll('$TEXT$', this.binary64Name ?? binary64Name)
            .trimEnd()
            .split('\n'),
          ''
        );
      }
      if (
        ['pascal', 'lean', 'c', 'cpp', 'd', 'r', 'gml'].includes(
          printerId(this.syntax)
        )
      ) {
        const routine = this.realPrinterLines();
        if (routine.length) {
          lines.push(...routine, '');
        }
      }
      return lines;
    }
  };
