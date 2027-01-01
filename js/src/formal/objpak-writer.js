import { walk } from '../meta/tree.js';
import { objpakRuntime } from './objpak-runtime.js';
import { objpakExpression } from './objpak-expressions.js';

const collections = (Base) =>
  class extends Base {
    program(program) {
      const used = new Set();
      walk(program, (current) => {
        if (current.name) {
          used.add(current.name);
        }
        if (current.variable) {
          used.add(current.variable);
        }
        if (current.kind === 'Call') {
          used.add(current.callee.split('.')[0]);
        }
      });
      this.objpakNativeCount = 'utNativeCount';
      while (used.has(this.objpakNativeCount)) {
        this.objpakNativeCount += '_';
      }
      this.objpakNativeArgs = 'utNativeArgs';
      while (used.has(this.objpakNativeArgs)) {
        this.objpakNativeArgs += '_';
      }
      this.objpakHasArguments = false;
      this.objpakArgumentBuffer = false;
      walk(program, (current) => {
        if (current.kind === 'ProcessArguments') {
          this.objpakHasArguments = true;
          this.objpakArgumentBuffer ||= current.callee === 'process_arguments';
        }
      });
      this.objpakTextObjects = new Set();
      this.objpakCollections = new Set();
      this.objpakName = 'UtObjpakSet';
      while (used.has(this.objpakName)) {
        this.objpakName += '_';
      }
      return super.program(program);
    }

    expression(expression, parent = 0) {
      return (
        objpakExpression(this, expression) ??
        super.expression(expression, parent)
      );
    }

    // Only process arguments and their aliases use OrdCltn. Text array
    // parameters and literal arrays use the ordinary C representation.
    isObjpakCollection(value) {
      return (
        this.syntax.id === 'objc' &&
        ((value.kind === 'ProcessArguments' && !value.callee) ||
          value.type === 'set<text>' ||
          (value.kind === 'Name' && this.objpakCollections.has(value.name)))
      );
    }

    body(block) {
      if (this.syntax.id !== 'objc') {
        return super.body(block);
      }
      const previous = this.objpakCollections;
      this.objpakCollections = new Set(previous);
      super.body(block);
      this.objpakCollections = previous;
      return undefined;
    }

    statement(statement) {
      const result = super.statement(statement);
      if (this.syntax.id === 'objc' && statement.kind === 'Declaration') {
        if (statement.value && this.isObjpakCollection(statement.value)) {
          this.objpakCollections.add(statement.name);
        } else {
          this.objpakCollections.delete(statement.name);
        }
      }
      return result;
    }

    forEachLoop(statement) {
      if (this.isObjpakCollection(statement.array)) {
        this.line(
          `[${this.expression(statement.array)} do:{ :${this.variable(statement.variable)} |`
        );
        this.depth++;
        const previous = this.objpakTextObjects;
        this.objpakTextObjects = new Set(previous).add(statement.variable);
        this.body(statement.body);
        this.objpakTextObjects = previous;
        this.depth--;
        this.line('}];');
        return;
      }
      if (this.id === 'rust' && statement.array.type === 'set<text>') {
        this.openBlock(
          `for ${this.variable(statement.variable)} in ${this.expression(statement.array)}.iter()`
        );
        this.body(statement.body);
        this.closeBlock();
        return;
      }
      return super.forEachLoop(statement);
    }
  };

export const withObjpakWriter = (Base) =>
  class extends collections(Base) {
    mainHeader() {
      return this.syntax.id === 'objc' && this.objpakHasArguments
        ? `int main(int ${this.objpakNativeCount}, char **${this.objpakNativeArgs})`
        : super.mainHeader();
    }
    main(program) {
      if (
        this.objpakHasArguments &&
        ['java', 'c', 'cpp', 'scala', 'groovy', 'kotlin', 'dart'].includes(
          this.syntax.id
        )
      ) {
        const [count, vector] = program.mainParameters ?? [];
        const n = count ? this.variable(count.name) : this.objpakNativeCount;
        const args = vector
          ? this.variable(vector.name)
          : this.objpakNativeArgs;
        this.comments(program, 'mainComments');
        if (this.syntax.id === 'groovy') {
          this.line('CommonLibrary.setProcessArguments(this, args)');
          this.body(program.main);
          return;
        }
        if (this.syntax.id === 'dart') {
          this.openBlock(`void main(List<String> ${args})`);
          this.line(`utSetProcessArguments(${args});`);
        } else if (this.syntax.id === 'kotlin') {
          this.openBlock(`fun main(${args}: Array<String>)`);
          this.line(`utSetProcessArguments(${args})`);
        } else if (this.syntax.id === 'scala') {
          this.openBlock(`def main(${args}: Array[String]): Unit =`);
          this.line(`CommonLibrary.setProcessArguments(${args})`);
        } else if (this.syntax.id === 'java') {
          this.openBlock(`public static void main(String[] ${args})`);
          this.line(`CommonLibrary.setProcessArguments(${args});`);
        } else {
          this.openBlock(`int main(int ${n}, char **${args})`);
          this.line(`ut_set_process_arguments(${n}, ${args});`);
        }
        this.body(program.main);
        this.closeBlock();
        return;
      }
      if (this.syntax.id !== 'objc') {
        return super.main(program);
      }
      this.comments(program, 'mainComments');
      this.openBlock(this.mainHeader());
      if (this.objpakArgumentBuffer) {
        this.line(
          `ut_set_process_arguments(${this.objpakNativeCount}, ${this.objpakNativeArgs});`
        );
      }
      this.body(program.main);
      // POC compiles as C89, where falling off main has no defined exit status.
      this.line('return 0;');
      this.closeBlock();
    }
    declaration(statement) {
      if (
        this.syntax.id === 'objc' &&
        ['set<text>', 'array<text>'].includes(statement.type)
      ) {
        return `id ${this.variable(statement.name)} = ${this.expression(statement.value)};`;
      }
      return super.declaration(statement);
    }
    prelude(program) {
      const lines = super.prelude(program);
      if (
        this.syntax.id === 'objc' &&
        (this.uses.has('objpak') || this.uses.has('objpak-set'))
      ) {
        lines.push('#include <objpak.h>', '');
      }
      if (this.uses.has('objpak-set')) {
        lines.push(
          ...objpakRuntime[this.syntax.id]
            .replaceAll('$SET$', this.objpakName)
            .trimEnd()
            .split('\n'),
          ''
        );
      }
      return lines;
    }
  };
