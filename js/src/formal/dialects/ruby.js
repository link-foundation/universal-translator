import { inheritOrigin } from '../../translation/source-origins.js';

const isStatement = ({ kind }) => kind !== 'Comment' && kind !== 'Blank';
const nil = { kind: 'Evaluate', expression: { kind: 'Name', name: 'nil' } };

export const ruby = {
  emitter: (Base) =>
    class RubyEmitter extends Base {
      functionDefinition(method) {
        const { body } = method;
        if (body.statements.findLast(isStatement)?.kind !== 'Evaluate') {
          return super.functionDefinition(method);
        }
        return super.functionDefinition({
          ...method,
          body: { ...body, statements: [...body.statements, nil] },
        });
      }
    },
  parser: (Base) =>
    class RubyParser extends Base {
      functionDefinition() {
        const method = super.functionDefinition();
        const { statements } = method.body;
        const index = statements.findLastIndex(isStatement);
        const tail = statements[index];
        if (tail?.kind === 'Evaluate') {
          const { expression, ...statement } = tail;
          if (expression.kind === 'Name' && expression.name === 'nil') {
            // A final nil leaves a method without a result.
            statements.splice(index, 1);
          } else if (
            expression.kind !== 'Call' ||
            !['puts', 'print'].includes(expression.callee)
          ) {
            // Kernel's output calls already print and return nil.
            statements[index] = inheritOrigin(
              { ...statement, kind: 'Return', value: expression },
              tail
            );
          }
        }
        return method;
      }
    },
};
