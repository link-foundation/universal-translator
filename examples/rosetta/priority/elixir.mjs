// Independent template for the Python integer fixture subset. Pass the entire
// store through each control expression, including variables left unchanged.
import { decimalOperand } from '../../../experiments/issue-57-session/integer-fixtures.mjs';
import { fixtureLocals } from '../../../experiments/issue-57-session/integer-locals.mjs';

function value(program, item) {
  const { op } = item;
  const left = decimalOperand(program, 'elixir', item.left);
  const right = decimalOperand(program, 'elixir', item.right);
  if (!op) {
    return left;
  }
  if (op === '//') {
    return `div(${left}, ${right})`;
  }
  if (op === '%') {
    return `rem(${left}, ${right})`;
  }
  return `${left} ${op} ${right}`;
}
export function elixirInteger(program) {
  const { names, statements } = fixtureLocals(program, 'elixir');
  const state = `{${names.join(', ')}}`;
  const lines = names.map((name) => `${name} = 0`);
  let depth = 0;
  function write(line) {
    lines.push('  '.repeat(depth) + line);
  }
  for (const item of statements) {
    if (item.control === 'while' && item.end) {
      write(`{:cont, ${state}}`);
      depth--;
      write('else');
      depth++;
      write(`{:halt, ${state}}`);
      depth--;
      write('end');
      depth--;
      write('end');
    } else if (item.end) {
      write(state);
      depth--;
      write('else');
      depth++;
      write(state);
      depth--;
      write('end');
    } else if (item.control === 'while') {
      write(
        `${state} = Enum.reduce_while Stream.cycle([nil]), ${state}, fn _, ${state} ->`
      );
      depth++;
      write(`if ${value(program, item)} do`);
      depth++;
    } else if (item.control === 'if') {
      write(`${state} = if ${value(program, item)} do`);
      depth++;
    } else if (item.literal !== undefined) {
      write(
        `IO.${item.newline ? 'puts' : 'write'} ${JSON.stringify(item.literal)}`
      );
    } else if (item.output) {
      write(
        `IO.${item.newline === false ? 'write' : 'puts'} ${value(program, item)}`
      );
    } else {
      write(`${item.name} = ${value(program, item)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
