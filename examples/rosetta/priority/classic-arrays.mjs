// Independent container and traversal examples using only the Python vectors.
import runtime from '../../../data/runtime/agda-equations.json' with { type: 'json' };

export function actions(steps) {
  return `${runtime.library.join(
    '\n'
  )}\n\nmain : IO ⊤\nmain = (execute ${steps.reduceRight(
    (body, head) =>
      head.startsWith('(local ')
        ? `${head}${body}))`
        : `(next ${head} ${body})`,
    'done'
  )})\n`;
}

const number = (value) => ['number', value];
const name = (key) => ['name', key];
const op = (key, left, right) => [key, { left, right }];
function controlledRows(key, total, values, real) {
  const rows = [
    [
      0,
      'declare',
      {
        name: name(key),
        value: values.length
          ? ['array', { elements: ['items', values.map(number)] }]
          : ['new-array', { length: number('0'), fill: number('0.0') }],
      },
    ],
  ];
  const each = [0, 'for-each', { variable: name('entry'), array: name(key) }];
  if (!real) {
    return [...rows, each, [1, 'print-line', { value: name('entry') }]];
  }
  rows.push(
    [0, 'declare', { name: name(total), value: number('0.0') }],
    each,
    [
      1,
      'assign',
      {
        name: name(total),
        value: op(
          'add',
          name(total),
          op('multiply', name('entry'), name('entry'))
        ),
      },
    ],
    [0, 'print-line', { value: name(total) }]
  );
  return rows;
}
function agdaArray(key, total, values, real) {
  const elements = values.map((v) =>
    real
      ? `(decimal ${v.startsWith('-') ? `(primFloatNegate ${v.slice(1)})` : v})`
      : `(integer ${v.startsWith('-') ? `(negsuc ${-Number(v) - 1})` : `(pos ${v})`})`
  );
  const list = elements.length
    ? elements.reduceRight((tail, head) => `(cons ${head} ${tail})`, 'empty')
    : '(fill (integer (pos 0)) (decimal 0.0))';
  const data = `(local ${real ? 'Reals' : 'Ints'} ${list} (λ v-${key} → `;
  if (!real) {
    return [
      data,
      `(each Int (fetch v-${key}) (λ v-entry → (next (line (asInt (fetch v-entry))) done)))`,
    ];
  }
  return [
    data,
    `(local Float (decimal 0.0) (λ v-${total} → `,
    `(each Float (fetch v-${key}) (λ v-entry → (next (assign v-${total} (addF (fetch v-${total}) (multiplyF (fetch v-entry) (fetch v-entry)))) done)))`,
    `(line (asDecimal (fetch v-${total})))`,
  ];
}
const empty = {
  rattle: 'vec![0.0; 0 as usize]',
  blood: 'Vec.filled(0, 0.0)',
  kova: 'List<f64>.filled(usize(0), 0.0)',
  crystal: 'Array.new(0, 0.0)',
  elixir: 'List.duplicate(0.0, 0)',
};
function nativeArray(id, syntax, key, total, values, real) {
  const literal = `[${values.join(', ')}]`;
  const list =
    {
      rattle: `vec!${literal}`,
      kova: `List<${real ? 'f64' : 'i64'}>.from(${literal})`,
    }[id] ?? literal;
  const term = syntax.term ?? ';';
  const prefix = ['crystal', 'elixir'].includes(id) ? '' : 'let ';
  const annotation = id === 'blood' ? `: Vec<${real ? 'f64' : 'i64'}>` : '';
  const lines = [
    `${prefix}${key}${annotation} = ${values.length ? list : empty[id]}${term}`,
  ];
  const each =
    {
      crystal: `(${key}).each do |entry|`,
      elixir: `for entry <- ${key} do`,
      rattle: `for &entry in &${key} {`,
    }[id] ?? `for entry in ${key} {`;
  const end = syntax.close ?? '}';
  const print = (x) => syntax.print.replace('%s', x);
  if (!real) {
    return [...lines, each, `    ${print('entry')}`, end];
  }
  const add = `${total} = ${total} + entry * entry${term}`;
  if (id === 'elixir') {
    return [
      ...lines,
      `${total} = 0.0`,
      `{${total}} = for entry <- ${key}, reduce: {${total}} do`,
      `    {${total}} ->`,
      `        ${add}`,
      `        {${total}}`,
      'end',
      print(total),
    ];
  }
  return [
    ...lines,
    id === 'crystal'
      ? `${total} = 0.0`
      : syntax.declare
          .replace('%s', total)
          .replace('i64', 'f64')
          .replace('= 0', '= 0.0'),
    each,
    `    ${add}`,
    end,
    print(total),
  ];
}
export function arrays(pageid, python, render, templates) {
  const real = pageid === 780;
  const vectors = real
    ? [...python.matchAll(/^print\(squared_norm\((\[.*\])\)\)$/gmu)].map((m) =>
        JSON.parse(m[1])
      )
    : [JSON.parse(python.split('\n')[0].split(' = ')[1])];
  if (vectors.length !== (real ? 5 : 1)) {
    throw new Error('Unexpected vector count');
  }
  const samples = vectors.map((values, index) => [
    `samples${'abcde'[index]}`,
    `total${'abcde'[index]}`,
    values.map((n) => (real && Number.isInteger(n) ? n.toFixed(1) : String(n))),
    real,
  ]);
  const inputs = render(samples.flatMap((sample) => controlledRows(...sample)));
  inputs.agda = actions(samples.flatMap((sample) => agdaArray(...sample)));
  for (const [id, syntax] of Object.entries({
    ...templates,
    elixir: { term: '', close: 'end', print: 'IO.puts %s' },
  })) {
    const indent = '    '.repeat(syntax.level ?? (syntax.head ? 1 : 0));
    const lines = samples
      .flatMap((sample) => nativeArray(id, syntax, ...sample))
      .map((line) => indent + line);
    inputs[id] =
      `${[syntax.head, ...lines, syntax.tail].filter(Boolean).join('\n')}\n`;
  }
  return inputs;
}
