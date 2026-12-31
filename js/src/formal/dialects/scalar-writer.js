import { counterNote } from './kova-counters.js';
import { workerBody } from './kova-workers.js';
import { scalarHandles } from './scalar-handles.js';
import { scalarIO, signature, capabilityCall } from './scalar-io.js';
import { scalarBorrows } from './scalar-borrows.js';
import { rewrite, walk } from '../../meta/tree.js';
import {
  isPathOperation,
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
} from '../runtime-operations.js';
import { comprehension, stateTuple, controlledLoop } from './elixir-state.js';
import { renderLines } from '../../translation/emission-map.js';

export function scalarRange(id, name, from, to, { start, end }) {
  // Both compilers infer unsigned indices for untyped endpoints. A signed
  // literal at either end constrains the entire range, including 0 - n.
  if (id === 'blood' || id === 'kova') {
    const signed = (value) =>
      id === 'blood' ? `${value}i64` : `i64(${value})`;
    if (start.kind === 'Number') {
      from = signed(from);
    } else if (end.kind === 'Number') {
      to = signed(to);
    }
  }
  switch (id) {
    case 'crystal':
      return `(${from}...${to}).each do |${name}|`;
    case 'blood':
      return `for ${name} in ${from}..${to}`;
    case 'kova':
      return `for ${name} in ${from}..<${to}`;
    case 'elixir':
      // An explicit positive step keeps an empty range from counting down.
      return `for ${name} <- ${from}..(${to} - 1)//1 do`;
    default:
      return undefined;
  }
}

function hasNestedReturn(body) {
  let result = false;
  for (const statement of body.statements) {
    if (statement.kind !== 'Return' || !statement.value) {
      walk(statement, (s) => {
        result ||= s.kind === 'Return';
      });
    }
  }
  return result;
}
const agdaPrelude = [
  '{-# OPTIONS --guardedness #-}',
  'module Main where',
  'open import Data.Nat.Base using (ℕ; _+_; _*_; _<ᵇ_; _≤ᵇ_; _≡ᵇ_)',
  'open import Data.List.Base using (drop; upTo)',
  'open import Agda.Builtin.String renaming (primShowNat to show)',
  'open import Agda.Builtin.String using (String)',
  'open import Data.Bool.Base using (Bool; _∧_; _∨_; true; false; if_then_else_)',
  'open import Data.Bool.Show renaming (show to showBool)',
  'open import IO using (Main; run; putStr; putStrLn; _>>_)',
  'open import Function.Base using (flip)',
  'open IO.List renaming (mapM′ to visit)',
];

function unsupported(id, kind) {
  throw new Error(`Unsupported ${id} scalar construct: ${kind}`);
}

// Agda applies a function by juxtaposition. Parenthesize each operand so
// nested calls and infix expressions keep their grouping.
function agdaValue(e, value) {
  if (value.kind === 'Call') {
    return [
      value.callee,
      ...value.arguments.map((arg) => `(${agdaValue(e, arg)})`),
    ].join(' ');
  }
  if (value.kind === 'Binary') {
    const op = {
      add: '+',
      remainder: '%',
      divide: '/',
      multiply: '*',
      less: '<ᵇ',
      lessOrEqual: '≤ᵇ',
      equal: '≡ᵇ',
      and: '∧',
      or: '∨',
    }[value.operator];
    if (op) {
      return `(${agdaValue(e, value.left)}) ${op} (${agdaValue(e, value.right)})`;
    }
  }
  if (
    !['Name', 'Number', 'Text', 'Boolean'].includes(value.kind) ||
    value.value < 0 ||
    value.type === 'real'
  ) {
    unsupported('agda', value.kind);
  }
  return e.expression(value);
}

// Branches and nested visits are themselves IO actions in Agda.
function agdaAction(e, s) {
  switch (s.kind) {
    case 'Block':
      if (s.statements.length !== 1) {
        return unsupported('agda', 'action sequence');
      }
      return agdaAction(e, s.statements[0]);
    case 'Print':
      return e.print(s);
    case 'If': {
      const yes = agdaAction(e, s.then);
      const no = agdaAction(e, s.otherwise);
      return `if (${agdaValue(e, s.condition)}) then (${yes}) else (${no})`;
    }
    case 'CountingLoop': {
      const start = agdaValue(e, s.start);
      const end = agdaValue(e, s.end);
      const action = agdaAction(e, s.body);
      return `flip visit (drop (${start}) (upTo (${end}))) (λ ${s.variable} → ${action})`;
    }
    default:
      return unsupported('agda', s.kind);
  }
}

function agdaImports(e, program) {
  agdaPrelude.forEach((line) => e.line(line));
  if (!program.functions.length && !program.main.statements.length) {
    e.line('open import IO using (return)');
    e.line('open import Data.Unit.Polymorphic.Base using (tt)');
    e.line('main : Main');
    e.line('main = run (return tt)');
  }
  let division = false;
  walk(program, (item) => {
    division ||= ['divide', 'remainder'].includes(item.operator);
  });
  if (division) {
    e.line('open import Data.Nat.DivMod using (_/_; _%_)');
  }
}

// A status-only Kova main has no I/O capability or error union.
function kovaStatus(body) {
  const [exit] = body.statements;
  return (
    body.returnType === 'integer' &&
    body.statements.length === 1 &&
    exit.kind === 'Return' &&
    exit.value?.kind === 'Number'
  );
}

function kovaMain(emitter, program) {
  if (kovaStatus(program.main)) {
    emitter.line('fn main() u8 {');
    emitter.depth += 1;
    return;
  }
  const args = emitter.runtimeOperations.has('ProcessArguments')
    ? 'args: []String, '
    : '';
  const result = program.main.returnType === 'integer' ? 'u8' : '';
  emitter.line(`fn main(${args}io: std::Io) ${result}!std::IoError {`);
  emitter.depth += 1;
  if (args) {
    emitter.line('let ut_args = args');
  }
}
function writeMain(emitter, program, wrapped) {
  if (emitter.lines.length) {
    emitter.blank();
  }
  emitter.comments(program, 'mainComments');
  if (emitter.id === 'agda') {
    emitter.line('main : Main');
    emitter.line('main = run do');
    emitter.depth += 1;
  }
  if (emitter.id === 'blood') {
    const malformed = [
      'ReadCharacter',
      'ReadLine',
      'ReadFile',
      'ReadFileLines',
      'ProcessArguments',
      'TcpListen',
      'TcpConnect',
      'TcpReceive',
    ].some((k) => emitter.runtimeOperations.has(k))
      ? ', std.Malformed'
      : '';
    emitter.line(`pub fn main() fails { std.sys.IoError${malformed} } {`);
    emitter.depth += 1;
    emitter.line(
      emitter.runtimeOperations.has('ThreadStart')
        ? 'provide { std.sys.Host, std.sys.Threads.Live } {'
        : 'provide { std.sys.Host } {'
    );
    emitter.depth += 1;
  }
  if (emitter.id === 'kova') {
    kovaMain(emitter, program);
  }
  if (wrapped) {
    emitter.line('def main() do');
    emitter.depth += 1;
  }
  if (emitter.id === 'kova' && emitter.runtimeOperations.has('ThreadStart')) {
    workerBody(emitter, program);
  } else {
    emitter.body(program.main);
  }
  if (emitter.id === 'blood') {
    emitter.depth -= 1;
    emitter.line('}');
  }
  if (['blood', 'kova'].includes(emitter.id)) {
    emitter.depth -= 1;
    emitter.line('}');
  }
  if (wrapped) {
    emitter.depth -= 1;
    emitter.line('end');
  }
}
const withOutputAndControlFlow = (Base) =>
  class ScalarOutputAndControl extends Base {
    number(item, parent) {
      if (!item.fieldLiteral) {
        return super.number(item, parent);
      }
      const type = scalarType(this, item.type);
      const digits = super.number(item, 0);
      const value =
        this.id === 'kova' ? `${type}(${digits})` : `${digits}${type}`;
      return item.value < 0 && parent > 6 ? `(${value})` : value;
    }
    interpolation(parts) {
      if (['blood', 'kova', 'elixir'].includes(this.id)) {
        return this.outputString({ kind: 'Interpolation', parts }, false);
      }
      return super.interpolation(parts);
    }
    outputString(value, newline) {
      const sigil = this.id === 'elixir' ? '#' : '$';
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      return `"${parts
        .map((part) => {
          if (part.kind === 'Text') {
            return this.escape(part.value);
          }
          if (part.kind === 'Binary' && ['kova', 'blood'].includes(this.id)) {
            part = rewrite(part, (item) =>
              item.kind === 'Number' ? { ...item, fieldLiteral: true } : item
            );
          }
          let expression = this.expression(part);
          if (part.kind === 'Number' && ['kova', 'blood'].includes(this.id)) {
            const type = scalarType(this, part.type);
            expression =
              this.id === 'kova'
                ? `${type}(${expression})`
                : `${expression}${type}`;
          }
          return `${sigil}{${expression}}`;
        })
        .join('')}${newline ? '\\n' : ''}"`;
    }
    print({ value, newline }) {
      if (this.id === 'agda') {
        const arg = this.valueOfNode(value);
        const show = value.type === 'boolean' ? 'showBool' : 'show';
        const text = value.type === 'text' ? arg : `${show} (${arg})`;
        return `${newline ? 'putStrLn' : 'putStr'} (${text})`;
      }
      if (this.id === 'elixir') {
        return `IO.${newline ? 'puts' : 'write'}(${this.valueOfNode(value)})`;
      }
      const text = this.outputString(value, newline);
      return this.id === 'kova'
        ? `try stdout::print(${text}, io)`
        : `std.sys.Stdio.write_out(${text})?`;
    }

    terminator() {
      return '';
    }
    binary(expr, parent) {
      if (
        this.id === 'elixir' &&
        ['divide', 'remainder'].includes(expr.operator)
      ) {
        return `${expr.operator === 'divide' ? 'div' : 'rem'}(${this.expression(expr.left)}, ${this.expression(expr.right)})`;
      }
      return super.binary(expr, parent);
    }
    ifStatement(s) {
      if (this.id === 'agda') {
        this.line(agdaAction(this, s));
        return;
      }
      if (this.id !== 'elixir') {
        return super.ifStatement(s);
      }
      const tuple = stateTuple(s);
      const state = tuple !== '{}';
      this.openBlock(
        `${state ? `${tuple} = ` : ''}if ${this.condition(s.condition)} do`
      );
      this.body(s.then);
      if (state) {
        this.line(tuple);
      }
      if (s.otherwise || state) {
        this.depth -= 1;
        this.line('else');
        this.depth += 1;
        if (s.otherwise?.kind === 'If') {
          this.statement(s.otherwise);
        } else if (s.otherwise) {
          this.body(s.otherwise);
        }
        if (state) {
          this.line(tuple);
        }
      }
      this.closeBlock();
    }
    writeResult(s) {
      if (!s.value) {
        return this.line(
          this.id === 'elixir' ? 'throw({:ut_return, nil})' : 'return'
        );
      }
      if (this.id === 'elixir' && (this.depth > 2 || s.taggedReturn)) {
        return this.line(`throw({:ut_return, ${this.valueOfNode(s.value)}})`);
      }
      return this.line(
        (['kova', 'blood'].includes(this.id) ? 'return ' : '') +
          ownedValue(this, s.value)
      );
    }
    whileStatement(s) {
      if (this.id !== 'elixir') {
        return super.whileStatement(s);
      }
      if (controlledLoop(this, s)) {
        return;
      }
      const tuple = stateTuple(s);
      this.openBlock(
        `${tuple} = Enum.reduce_while Stream.cycle([nil]), ${tuple}, fn _, ${tuple} ->`
      );
      this.openBlock(`if ${this.condition(s.condition)} do`);
      this.body(s.body);
      this.line(`{:cont, ${tuple}}`);
      this.depth--;
      this.line('else');
      this.depth++;
      this.line(`{:halt, ${tuple}}`);
      this.closeBlock();
      this.closeBlock();
    }
    countingLoop(loop) {
      const note = this.id === 'kova' && counterNote(loop);
      if (note) {
        this.line(note);
        return super.countingLoop({ ...loop, variable: '_' });
      }
      if (this.id !== 'agda') {
        return super.countingLoop(loop);
      }
      this.line(agdaAction(this, loop));
    }
  };

function bindingPrefix(id, s) {
  if (id === 'agda') {
    return 'let ';
  }
  if (s.kind !== 'Declaration' || id === 'elixir') {
    return '';
  }
  return id === 'kova' && (s.mutable || s.elementsAssigned) ? 'var ' : 'let ';
}

// Indexed text is borrowed. A stored or returned value needs its own copy.
function ownedValue(writer, value) {
  const code = writer.valueOfNode(value);
  return ['blood', 'kova'].includes(writer.id) &&
    value.kind === 'Index' &&
    value.type === 'text'
    ? `${code}.clone()`
    : code;
}

// Restrict the suffix to simple text that cannot borrow the receiver.
function kovaAppendSuffix({ kind, name, value }) {
  if (
    kind !== 'Assignment' ||
    value.kind !== 'Interpolation' ||
    value.parts.length !== 2
  ) {
    return null;
  }
  const [first, suffix] = value.parts;
  if (first.kind !== 'Name' || first.name !== name || first.type !== 'text') {
    return null;
  }
  return suffix.kind === 'Text' ||
    (suffix.kind === 'Name' && suffix.type === 'text' && suffix.name !== name)
    ? suffix
    : null;
}

function scalarBinding(writer, statement) {
  const suffix = writer.id === 'kova' && kovaAppendSuffix(statement);
  if (suffix) {
    return `${statement.name}->append(${writer.valueOfNode(suffix)})`;
  }
  const prefix = bindingPrefix(writer.id, statement);
  const { name, type, value } = statement;
  const annotation =
    prefix &&
    ((['kova', 'blood'].includes(writer.id) &&
      (statement.copySource ||
        value.kind === 'Number' ||
        (value.kind === 'Binary' && ['integer', 'real'].includes(type)))) ||
      (writer.id === 'blood' &&
        ['NewArray', 'ArrayLiteral'].includes(value.kind)))
      ? `: ${scalarType(writer, type)}`
      : '';
  return `${prefix}${name}${annotation} = ${ownedValue(writer, value)}`;
}

function isComprehension(id, s) {
  return id === 'elixir' && ['CountingLoop', 'ForEach'].includes(s.kind);
}

function kovaImports(emitter, program, main, helpers) {
  const utf8 = helpers.some((line) => line.includes('utf8::'));
  if (utf8) {
    emitter.line('import std::utf8');
  }
  let math = false;
  walk(program, (item) => {
    math ||=
      item.kind === 'Binary' &&
      item.operator === 'power' &&
      item.type === 'real';
  });
  if (
    !math &&
    (!main || kovaStatus(program.main)) &&
    !program.functions.some((f) => f.stdio || f.fs || f.net)
  ) {
    return;
  }
  emitter.line('import std');
  if (math) {
    emitter.line('import std::math');
  }
  if (emitter.runtimeOperations.has('RandomBelow')) {
    emitter.line('import std::random');
  }
  if (
    [...emitter.runtimeOperations.keys()].some((kind) => kind.startsWith('Tcp'))
  ) {
    emitter.line('import std::net');
  }
  if (emitter.runtimeOperations.has('TcpReceive')) {
    emitter.line('import std::stream');
  }
  let prints = false;
  let errors = false;
  walk(program, (item) => {
    prints ||= item.kind === 'Print';
    errors ||= item.kind === 'PrintError';
  });
  if (errors) {
    emitter.line('import std::stderr');
  }
  if (prints) {
    emitter.line('import std::stdout');
  }
  if (
    ['ReadByte', 'WriteByte', 'ReadCharacter', 'ReadLine'].some((k) =>
      emitter.runtimeOperations.has(k)
    ) ||
    [...emitter.runtimeOperations.keys()].some(isPathOperation)
  ) {
    emitter.line('import std::fs');
  }
  if (emitter.runtimeOperations.has('MakeDirectory')) {
    emitter.line('import std::path');
  }
}

function scalarParameter(writer, p) {
  const type = scalarType(writer, p.type);
  if (p.handleMode) {
    return writer.id === 'blood'
      ? `${p.handleMode} ${p.name}: ${type}`
      : `${p.name}: ${p.handleMode} ${type}`;
  }
  if (!p.writable) {
    return `${p.name}: ${type}`;
  }
  return writer.id === 'blood'
    ? `mut ${p.name}: ${type}`
    : `${p.name}: mut ${type}`;
}

function scalarType(writer, type) {
  if (['array', 'array<text>', 'array<real>'].includes(type)) {
    const text = writer.id === 'blood' ? 'str' : 'String';
    const element =
      { 'array<text>': text, 'array<real>': 'f64' }[type] ?? 'i64';
    return writer.id === 'kova' ? `List<${element}>` : `Vec<${element}>`;
  }
  if (type === 'thread-handle') {
    return writer.id === 'blood' ? 'std.sys.Thread<i64>' : 'UtThreadHandle';
  }
  if (['tcp-stream', 'tcp-listener'].includes(type)) {
    return writer.id === 'blood'
      ? 'std.os.Fd'
      : type === 'tcp-stream'
        ? 'net::Connection'
        : 'net::Listener';
  }
  if (type === 'map') {
    return 'UtCollection';
  }
  if (type === 'real' && ['kova', 'blood'].includes(writer.id)) {
    return 'f64';
  }
  return writer.syntax.types[type] ?? unsupported(writer.id, type);
}
export const scalarWriter = (Base) =>
  class ScalarEmitter extends withOutputAndControlFlow(Base) {
    call(item) {
      return capabilityCall(this, item) ?? super.call(item);
    }
    valueOfNode(value) {
      if (this.id === 'agda') {
        return agdaValue(this, value);
      }
      if (value.kind === 'Interpolation') {
        return this.outputString(value, false);
      }
      return this.expression(value);
    }
    statement(s) {
      if (this.id === 'elixir' && s.kind === 'LoopControl' && s.loopState) {
        const tag = s.action === 'break' ? 'halt' : 'cont';
        return this.line(`throw({:ut_loop, {:${tag}, ${s.loopState}}})`);
      }
      if (isComprehension(this.id, s)) {
        return comprehension(this, s);
      }
      if (
        [
          'Comment',
          'Blank',
          'Print',
          'PrintError',
          'If',
          'While',
          'LoopControl',
          'CountingLoop',
          'IndexAssignment',
          'ArrayAppend',
          'ForEach',
        ].includes(s.kind)
      ) {
        return super.statement(s);
      }
      if (s.kind === 'Return') {
        return this.writeResult(s);
      }
      if (s.kind === 'Evaluate') {
        return this.line(this.valueOfNode(s.expression));
      }
      if (['Declaration', 'Assignment'].includes(s.kind) && s.value) {
        return this.line(scalarBinding(this, s));
      }
      return unsupported(this.id, s.kind);
    }
    functionDefinition(f) {
      this.comments(f, 'comments');
      const params = f.parameters.map((p) => p.name);
      if (this.id === 'agda') {
        const statements = f.body.statements.filter(
          (s) => !['Comment', 'Blank'].includes(s.kind)
        );
        if (statements.length !== 1 || statements[0].kind !== 'Return') {
          unsupported(this.id, 'non-expression function');
        }
        const types = [...f.parameters.map((p) => p.type), f.returnType].map(
          (t) => scalarType(this, t)
        );
        this.line(`${f.name} : ${types.join(' → ')}`);
        for (const s of f.body.statements) {
          if (s.kind === 'Return') {
            this.line(
              `${[f.name, ...params].join(' ')} = ${this.valueOfNode(s.value)}`
            );
          } else {
            this.statement(s);
          }
        }
        return;
      }
      if (this.id === 'elixir') {
        this.line(
          f.returnScope ? 'try do' : `def ${f.name}(${params.join(', ')}) do`
        );
      } else {
        const args = f.parameters.map((p) => scalarParameter(this, p));
        const result =
          f.returnType === 'nothing'
            ? ''
            : (this.id === 'kova' ? ' ' : ' -> ') +
              scalarType(this, f.returnType);
        this.line(signature(this.id, f, args, result));
      }
      this.depth += 1;
      this.body(f.body);
      this.depth -= 1;
      if (this.id === 'elixir' && (f.returnScope || hasNestedReturn(f.body))) {
        this.line('catch');
        this.depth++;
        this.line('{:ut_return, value} -> value');
        this.depth--;
      }
      this.line(this.id === 'elixir' ? 'end' : '}');
    }
    program(program) {
      program = scalarBorrows(
        scalarHandles(scalarIO(program, this.id), this.id),
        this.id
      );
      this.comments(program, 'comments');
      const main =
        program.main.statements.length > 0 ||
        (!program.functions.length && ['blood', 'kova'].includes(this.id));
      prepareRuntimeOperations(this, program);
      const helpers = runtimeOperationDefinitions(this);
      const wrapped =
        this.id === 'elixir' &&
        (program.functions.length > 0 || helpers.length > 0);
      if (this.id === 'agda') {
        agdaImports(this, program);
      }
      if (this.id === 'blood') {
        this.line('namespace main');
      }
      if (this.id === 'kova') {
        kovaImports(this, program, main, helpers);
      }
      if (wrapped) {
        this.line('defmodule Main do');
        this.depth += 1;
      }
      for (const line of helpers) {
        this.line(line);
      }
      for (const f of program.functions) {
        if (this.lines.length) {
          this.blank();
        }
        this.functionDefinition(f);
      }
      if (main) {
        writeMain(this, program, wrapped);
      }
      if (wrapped) {
        this.depth -= 1;
        this.line('end');
        if (main) {
          this.line('Main.main()');
        }
      }
      return renderLines(this, this.lines);
    }
  };
