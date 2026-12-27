// A standalone projection takes its external table as a parameter. A deferred
// selection stores the projection and rows without traversing the table.
import data from '../../../data/runtime/agda-equations.json' with { type: 'json' };
import { name, node, text } from './tree.js';
import { sourceTree } from '../translation/source-syntax.js';

const prefix = `${data.selection.join('\n')}\n`;
const identifier = /^[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$/u;
const field = /^[A-Za-z_][A-Za-z_0-9 ]*$/u;
function render(input, variable, key, eager) {
  const result = eager ? 'List (Maybe A)' : 'Deferred A';
  const operation = eager ? 'project' : 'defer';
  return `${prefix}select : {A : Set} → List (Row A) → ${result}\nselect v-${input} = ${operation} (λ v-${variable} → v-${variable} "${key}") v-${input}\n`;
}

export function selectionPlan(program) {
  if (
    program.functions?.length ||
    program.definitions?.length ||
    program.imports?.length ||
    !program.main
  ) {
    return;
  }
  const items = program.main.statements.filter(
    (x) => !['Blank', 'Comment'].includes(x.kind)
  );
  if (
    items.length !== 1 ||
    items[0].kind !== 'Evaluate' ||
    items[0].expression?.kind !== 'Query'
  ) {
    return;
  }
  return project(items[0].expression);
}

function project({ source, variable, projection, condition, eager }) {
  if (
    source.kind !== 'Name' ||
    source.type ||
    condition.kind !== 'Boolean' ||
    condition.value !== true ||
    projection.kind !== 'Index' ||
    projection.array.kind !== 'Name' ||
    projection.array.name !== variable ||
    projection.index.kind !== 'Text' ||
    !field.test(projection.index.value)
  ) {
    return;
  }
  const input = source.name.replaceAll('_', '-');
  const row = variable.replaceAll('_', '-');
  if (identifier.test(input) && identifier.test(row)) {
    return render(input, row, projection.index.value, eager !== false);
  }
}

export function readSelection(source) {
  if (!source.startsWith(prefix)) {
    return;
  }
  const result =
    /\nselect v-([a-zA-Z0-9-]+) = (project|defer) \(λ v-([a-zA-Z0-9-]+) → v-[a-zA-Z0-9-]+ "([A-Za-z_][A-Za-z_0-9 ]*)"\) v-[a-zA-Z0-9-]+\n$/u.exec(
      source
    );
  if (!result) {
    return;
  }
  const [, input, operation, row, key] = result;
  const eager = operation === 'project';
  if (
    !identifier.test(input) ||
    !identifier.test(row) ||
    render(input, row, key, eager) !== source
  ) {
    return;
  }
  const variable = row.replaceAll('-', '_');
  const expression = node('Query', {
    source: name(input.replaceAll('-', '_')),
    variable,
    projection: node('Index', { array: name(variable), index: text(key) }),
    condition: node('Boolean', { value: true }),
    eager,
  });
  const items = [node('Evaluate', { expression })];
  return { ...sourceTree(source, 'agda', { items }), items };
}
