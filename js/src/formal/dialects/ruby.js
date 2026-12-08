import { inheritOrigin } from '../../translation/source-origins.js';

export const ruby = {
  parser: (Base) =>
    class RubyParser extends Base {
      functionDefinition() {
        const method = super.functionDefinition();
        const { statements } = method.body;
        const tail = statements.at(-1);
        if (tail?.kind === 'Evaluate') {
          const { expression, ...statement } = tail;
          statements[statements.length - 1] = inheritOrigin(
            { ...statement, kind: 'Return', value: expression },
            tail
          );
        }
        return method;
      }
    },
};
