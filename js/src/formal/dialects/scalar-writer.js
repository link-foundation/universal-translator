import { renderLines } from '../../translation/emission-map.js';

const agdaPrelude = [
  '{-# OPTIONS --guardedness #-}',
  'module Main where',
  'open import Data.Nat using (ℕ; _+_; _*_)',
  'open import Data.Nat.Show using (show)',
  'open import Data.String using (String)',
  'open import Data.Bool using (Bool; true; false)',
  'open import Data.Bool.Show renaming (show to showBool)',
  'open import IO using (Main; run; putStr; putStrLn; _>>_)',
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
  if (value.kind === 'Binary' && ['add', 'multiply'].includes(value.operator)) {
    return `(${agdaValue(e, value.left)}) ${
      value.operator === 'add' ? '+' : '*'
    } (${agdaValue(e, value.right)})`;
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

export const scalarWriter = (Base) =>
  class ScalarEmitter extends Base {
    scalarType(type) {
      return this.syntax.types[type] ?? unsupported(this.id, type);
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
    outputString(value, newline) {
      const sigil = this.id === 'elixir' ? '#' : '$';
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      return `"${parts
        .map((part) =>
          part.kind === 'Text'
            ? this.escape(part.value)
            : `${sigil}{${this.expression(part)}}`
        )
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
    statement(s) {
      if (['Comment', 'Blank', 'Print'].includes(s.kind)) {
        return super.statement(s);
      }
      if (s.kind === 'Return' && s.value) {
        return this.line(
          (this.id === 'kova' ? 'return ' : '') + this.valueOfNode(s.value)
        );
      }
      if (s.kind === 'Evaluate') {
        return this.line(this.valueOfNode(s.expression));
      }
      if (['Declaration', 'Assignment'].includes(s.kind) && s.value) {
        if (this.id === 'agda' && (s.mutable || s.kind === 'Assignment')) {
          unsupported(this.id, 'mutation');
        }
        let prefix = '';
        if (s.kind === 'Declaration' && this.id !== 'elixir') {
          prefix = s.mutable
            ? this.id === 'kova'
              ? 'var '
              : 'let mut '
            : 'let ';
        }
        return this.line(`${prefix + s.name} = ${this.valueOfNode(s.value)}`);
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
          (t) => this.scalarType(t)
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
        this.line(`def ${f.name}(${params.join(', ')}) do`);
      } else {
        const args = f.parameters
          .map((p) => `${p.name}: ${this.scalarType(p.type)}`)
          .join(', ');
        const result =
          f.returnType === 'nothing'
            ? ''
            : (this.id === 'kova' ? ' ' : ' -> ') +
              this.scalarType(f.returnType);
        this.line(`fn ${f.name}(${args})${result} {`);
      }
      this.depth += 1;
      this.body(f.body);
      this.depth -= 1;
      this.line(this.id === 'elixir' ? 'end' : '}');
    }
    program(program) {
      this.comments(program, 'comments');
      const main = program.main.statements.length > 0;
      const wrapped = this.id === 'elixir' && program.functions.length > 0;
      if (this.id === 'agda') {
        agdaPrelude.forEach((line) => this.line(line));
      }
      if (this.id === 'blood') {
        this.line('namespace main');
      }
      if (this.id === 'kova' && main) {
        this.line('import std');
        this.line('import std::stdout');
      }
      if (wrapped) {
        this.line('defmodule Main do');
        this.depth += 1;
      }
      for (const f of program.functions) {
        if (this.lines.length) {
          this.blank();
        }
        this.functionDefinition(f);
      }
      if (main) {
        if (this.lines.length) {
          this.blank();
        }
        this.comments(program, 'mainComments');
        if (this.id === 'agda') {
          this.line('main : Main');
          this.line('main = run do');
          this.depth += 1;
        }
        if (this.id === 'blood') {
          this.line('pub fn main() fails { std.sys.IoError } {');
          this.depth += 1;
          this.line('provide { std.sys.Host } {');
          this.depth += 1;
        }
        if (this.id === 'kova') {
          this.line('fn main(io: std::Io) !std::IoError {');
          this.depth += 1;
        }
        if (wrapped) {
          this.line('def main() do');
          this.depth += 1;
        }
        this.body(program.main);
        if (this.id === 'blood') {
          this.depth -= 1;
          this.line('}');
        }
        if (['blood', 'kova'].includes(this.id)) {
          this.depth -= 1;
          this.line('}');
        }
        if (wrapped) {
          this.depth -= 1;
          this.line('end');
        }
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
