// Technical operation names stay quoted inside the language's own expression
// syntax. Profiles can supply their own phrases without changing vocabulary.
import { node, number } from './tree.js';
import { ioOperations } from './io.js';
import { collectionOperations } from './collections.js';
import { sqlBinaryOperators, sqlUnaryOperators } from './sql-values.js';
import { productionSchema, technicalSyntax } from './natural-syntax.js';
const ioByName = new Map(
  [...ioOperations].map(([kind, spec]) => [spec.name, { ...spec, kind }])
);
export const collectionKeys = [
  'object-self',
  'object-get',
  'object-new',
  'object-new-without-arguments',
  'object-call',
  'object-call-without-arguments',
  ...ioByName.keys(),
  ...collectionOperations.keys(),
  'process-arguments',
  'objpak-string-set',
  'function-reference',
  'invoke',
  'invoke-without-arguments',
  'lambda',
  'lambda-without-parameters',
  'format-text',
  'set-insert',
  'prefix-update',
  'postfix-update',
  'sql-null',
  'sql-binary',
  'sql-between',
  'sql-in',
  'sql-unary',
  'sql-truth',
];
const slots = {
  ...Object.fromEntries(
    [...collectionOperations].map(([key, spec]) => [
      key,
      ['collection', ...(spec.key ? ['key'] : []), 'value'].slice(
        0,
        spec.arity
      ),
    ])
  ),
  ...Object.fromEntries(
    [...ioByName].map(([key, { parameters }]) => [key, parameters])
  ),
  'process-arguments': ['includeProgram'],
  'objpak-string-set': [],
  'function-reference': ['name'],
  invoke: ['target', 'arguments'],
  'invoke-without-arguments': ['target'],
  lambda: ['parameters', 'body'],
  'lambda-without-parameters': ['body'],
  'format-text': ['value'],
  'set-insert': ['collection', 'value'],
  'prefix-update': ['operand', 'delta'],
  'postfix-update': ['operand', 'delta'],
  'sql-null': [],
  'sql-binary': ['operator', 'left', 'right'],
  'sql-between': ['value', 'lower', 'upper'],
  'sql-in': ['value', 'choices'],
  'sql-unary': ['operator', 'operand'],
  'sql-truth': ['operand'],
};
export function collectionTemplates(language) {
  return Object.fromEntries(
    [
      ...new Set([
        ...collectionKeys,
        ...[...productionSchema.keys()].filter((key) =>
          key.startsWith('object-')
        ),
      ]),
    ].map((key) => [
      key,
      [
        technicalSyntax(
          language,
          key,
          slots[key] ?? [...productionSchema.get(key).captures.keys()]
        ),
      ],
    ])
  );
}
function sqlOperation(key, values) {
  const [kind, operators] =
    key === 'sql-binary'
      ? ['SqlBinary', sqlBinaryOperators]
      : ['SqlUnary', sqlUnaryOperators];
  return values.operator?.kind === 'Text' &&
    operators.has(values.operator.value)
    ? node(kind, { ...values, operator: values.operator.value })
    : undefined;
}

function updateNode(key, values) {
  return values.delta?.kind === 'Number' &&
    [-1, 1].includes(values.delta.value) &&
    values.operand?.kind === 'Name'
    ? node('Update', {
        ...values,
        delta: values.delta.value,
        prefix: key === 'prefix-update',
      })
    : undefined;
}

export function collectionNode(key, values) {
  if (collectionOperations.has(key)) {
    return node('CollectionCall', {
      operation: key,
      arguments: slots[key].map((parameter) => values[parameter]),
    });
  }
  const operation = ioByName.get(key);
  if (operation) {
    return node(operation.kind, {
      arguments: operation.parameters.map((parameter) => values[parameter]),
    });
  }
  switch (key) {
    case 'sql-null':
      return node('Null');
    case 'sql-truth':
      return node('SqlTruth', values);
    case 'sql-between':
      return node('SqlBetween', values);
    case 'sql-in':
      return values.choices?.kind === 'ArrayLiteral'
        ? node('SqlIn', values)
        : undefined;
    case 'sql-binary':
    case 'sql-unary':
      return sqlOperation(key, values);
    case 'process-arguments':
      return values.includeProgram?.kind === 'Boolean'
        ? node('ProcessArguments', {
            includeProgram: values.includeProgram.value,
          })
        : undefined;
    case 'objpak-string-set':
      return node('SetLiteral', { elements: [], order: 'objpak-string' });
    default:
      return valueNode(key, values);
  }
}

function valueNode(key, values) {
  switch (key) {
    case 'function-reference':
      return node('FunctionReference', values);
    case 'invoke':
    case 'invoke-without-arguments':
      return node('Invoke', {
        target: values.target,
        arguments: values.arguments ?? [],
      });
    case 'lambda':
    case 'lambda-without-parameters':
      return node('Lambda', {
        parameters: values.parameters ?? [],
        body: values.body,
      });
    case 'format-text':
      return node('Interpolation', { parts: [values.value] });
    case 'set-insert':
      return node('SetInsert', values);
    default:
      return updateNode(key, values);
  }
}
function operationPhrase(expression) {
  const key =
    expression.kind === 'CollectionCall'
      ? expression.operation
      : ioOperations.get(expression.kind)?.name;
  if (key) {
    if (
      !Object.hasOwn(slots, key) ||
      slots[key].length !== expression.arguments.length
    ) {
      throw new Error(`Invalid arguments for ${key}`);
    }
    return {
      key,
      slots: Object.fromEntries(
        slots[key].map((parameter, index) => [
          parameter,
          expression.arguments[index],
        ])
      ),
    };
  }
  return undefined;
}

export function collectionPhrase(expression) {
  const operation = operationPhrase(expression);
  if (operation) {
    return operation;
  }
  switch (expression.kind) {
    case 'Null':
      return { key: 'sql-null', slots: {} };
    case 'SqlTruth':
      return { key: 'sql-truth', slots: { operand: expression.operand } };
    case 'SqlBetween': {
      const { value, lower, upper } = expression;
      return { key: 'sql-between', slots: { value, lower, upper } };
    }
    case 'SqlIn': {
      const { value, choices } = expression;
      return { key: 'sql-in', slots: { value, choices } };
    }
    case 'SqlUnary':
      return {
        key: 'sql-unary',
        slots: {
          operator: node('Text', { value: expression.operator }),
          operand: expression.operand,
        },
      };
    case 'SqlBinary':
      return {
        key: 'sql-binary',
        slots: {
          operator: node('Text', { value: expression.operator }),
          left: expression.left,
          right: expression.right,
        },
      };
    case 'ProcessArguments':
      return {
        key: 'process-arguments',
        slots: {
          includeProgram: node('Boolean', { value: expression.includeProgram }),
        },
      };
    case 'SetLiteral':
      if (expression.order !== 'objpak-string' || expression.elements.length) {
        throw new Error('Only an empty Objpak string set has this phrase');
      }
      return { key: 'objpak-string-set', slots: {} };
    case 'SetInsert':
      return {
        key: 'set-insert',
        slots: { collection: expression.collection, value: expression.value },
      };
    case 'Update':
      return {
        key: expression.prefix ? 'prefix-update' : 'postfix-update',
        slots: { operand: expression.operand, delta: number(expression.delta) },
      };
    default:
      return undefined;
  }
}
