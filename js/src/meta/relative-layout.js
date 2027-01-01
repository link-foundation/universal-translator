// A view for Links Notation. Byte ranges are only used to order links and
// choose their owners. The original tree remains the editable, lossless CST.
import { materializeMeta } from './source-layout.js';
import { walk } from './tree.js';

const link = (kind, value) => ({ kind, value });
const visible = (text) =>
  text
    .replaceAll('\\', '\\\\')
    .replaceAll('\r', '\\r')
    .replaceAll('\n', '\\n')
    .replaceAll('\t', '\\t');

// A newline can be a grammar token, a trivia leaf or part of a CRLF
// split across the two. Never inspect the inside of a string literal.
function gaps(children) {
  const result = [];
  let previous;
  let text = '';
  for (const child of children) {
    if (/^[ \t\r\n]+$/u.test(child.text)) {
      text += child.text;
      continue;
    }
    if (text) {
      result.push({ start: previous?.end ?? 0, previous, next: child, text });
      text = '';
    }
    previous = child;
  }
  if (text) {
    result.push({ start: previous?.end ?? 0, previous, text });
  }
  return result;
}

function defaults(spaces) {
  let lf = 0;
  let crlf = 0;
  let indent = '';
  for (const gap of spaces) {
    const parts = gap.text.split('\n');
    const prefix = parts.at(-1);
    if (
      (parts.length > 1 || !gap.previous) &&
      gap.next &&
      prefix &&
      (!indent || prefix.length < indent.length)
    ) {
      indent = prefix;
    }
    for (const part of parts.slice(0, -1)) {
      if (part.endsWith('\r')) {
        crlf++;
      } else {
        lf++;
      }
    }
  }
  return { lf, crlf, indent };
}

// In "a + a + a  + a" the token pair alone cannot identify the changed
// gap. Count matching pairs since the start of the current statement.
function occurrences(program, children, events) {
  const unusual = new Map(
    events
      .filter(({ item }) => item.kind === 'Whitespace')
      .map(({ start, item }) => [start, item])
  );
  if (!unusual.size) {
    return;
  }
  const starts = [];
  walk(program, (node) => {
    if (node.kind === 'Block') {
      for (const statement of node.statements) {
        const at = statement.layout?.start;
        if (at !== undefined && semantic(statement)) {
          starts.push(at);
        }
      }
    }
  });
  starts.sort((a, b) => a - b);
  const counts = new Map();
  let index = 0;
  let previous;
  for (const child of children) {
    if (/^[ \t\r\n]+$/u.test(child.text)) {
      continue;
    }
    if (previous) {
      while (starts[index] <= previous.start) {
        counts.clear();
        index++;
      }
      const key = JSON.stringify([previous.text, child.text]);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      const item = unusual.get(previous.end);
      if (item && count > 1) {
        item.occurrence = count;
      }
    }
    previous = child;
  }
}

// Only count symbols between the actual operands of a parsed expression.
// A minus sign in a string or a unary minus contributes no spacing rule.
function binarySpacing(program, children, spaces, style, events) {
  const operands = new Map();
  walk(program, (node) => {
    if (node.kind === 'Binary' || node.kind === 'SqlBinary') {
      const left = node.left?.layout?.end;
      const right = node.right?.layout?.start;
      if (left < right) {
        operands.set(left, right);
      }
    }
  });
  if (!operands.size) {
    return;
  }
  const tokens = children.filter((child) => !/^[ \t\r\n]+$/u.test(child.text));
  const widths = new Map(spaces.map(({ start, text }) => [start, text]));
  const edges = [];
  for (let i = 1; i < tokens.length - 1; i++) {
    const symbol = tokens[i];
    const left = tokens[i - 1];
    const right = tokens[i + 1];
    if (symbol.type === 'symbol' && operands.get(left.end) === right.start) {
      edges.push([left, symbol], [symbol, right]);
    }
  }
  const samples = edges
    .map(([previous, next]) => ({
      previous,
      next,
      text: widths.get(previous.end) ?? '',
    }))
    .filter(({ text }) => text === '' || text === ' ');
  if (samples.length) {
    const spaced =
      samples.filter(({ text }) => text).length * 2 >= samples.length;
    style.push(link('OperatorSpacing', spaced ? 'spaced' : 'compact'));
    for (const { previous, next, text } of samples) {
      if (Boolean(text) !== spaced) {
        events.push({
          start: previous.end,
          item: {
            ...link('Whitespace', text),
            after: visible(previous.text),
            before: visible(next.text),
          },
        });
      }
    }
  }
}

function blockStyle(children, spaces, indent, style) {
  if (/^ +$/u.test(indent)) {
    style.push(link('Indent', indent.length));
  } else if (indent) {
    style.push(link('Indent', indent === '\t' ? 'tab' : visible(indent)));
  }
  const braces = children.filter(
    (child) => child.type === 'symbol' && child.text === '{'
  );
  if (braces.length) {
    const breaks = spaces.filter(
      ({ next, text }) => next?.text === '{' && text.includes('\n')
    );
    style.push(
      link(
        'Braces',
        breaks.length * 2 > braces.length ? 'next-line' : 'same-line'
      )
    );
  }
}

function observe(program, { children, language }) {
  const spaces = gaps(children);
  const { lf, crlf, indent } = defaults(spaces);
  const style = [{ kind: 'ConcreteSyntax', language }];
  if (lf + crlf) {
    style.push(link('LineEnding', crlf > lf ? 'crlf' : 'lf'));
  }
  blockStyle(children, spaces, indent, style);
  style.push(
    link('FinalNewline', children.at(-1)?.text.endsWith('\n') ?? false)
  );

  const events = children
    .filter((child) => child.type === 'comment')
    .map(({ start, text }) => ({
      start,
      item: { kind: 'Comment', text: visible(text) },
    }));
  whitespace(events, spaces, crlf > lf ? '\r\n' : '\n', indent);
  binarySpacing(program, children, spaces, style, events);
  occurrences(program, children, events);
  return { style, events };
}

function whitespace(events, spaces, ending, indent) {
  for (const { start, previous, next, text } of spaces) {
    const parts = text.split(ending);
    const tail = parts.at(-1);
    const leading = parts.length > 1 || !previous;
    const ordinary = leading
      ? !tail ||
        (next &&
          indent &&
          tail === indent.repeat(Math.floor(tail.length / indent.length)))
      : next && text === ' ';
    if (!ordinary || parts.slice(0, -1).some(Boolean)) {
      events.push({
        start,
        item: {
          ...link('Whitespace', visible(text)),
          ...(previous && { after: visible(previous.text) }),
          ...(next && { before: visible(next.text) }),
        },
      });
    } else {
      const count = parts.length - (previous ? 2 : 1);
      if (count > 0) {
        events.push({
          start: start + (previous ? ending.length : 0),
          item: link('Empty', 'line'),
          count,
        });
      }
    }
  }
}

const semantic = (item) => !['Blank', 'Comment'].includes(item.kind);
const order = (a, b) => (a.start ?? Infinity) - (b.start ?? Infinity);

function sequence(events) {
  return events
    .sort(order)
    .flatMap(({ item, count = 1 }) => Array(count).fill(item));
}

// Split the script at intervening declarations so a program can refer to
// main in several places without duplicating the function's body.
function sections(program, functions, main) {
  const result = [];
  let script;
  let part = 0;
  for (const { field, index, start, end } of program.layout.references) {
    if (field === 'main.statements') {
      const statement = program.main.statements[index];
      // Explicit entry bodies own leading and trailing comments. A script
      // can instead have a file header before its first statement.
      if (!statement || (!semantic(statement) && !program.mainComments)) {
        continue;
      }
      if (!script) {
        script = {
          start,
          fn: main,
          item: { kind: 'Function', name: 'main' },
          statements: [],
        };
        result.push(script);
        part++;
        script.item.part = part;
      }
      script.end = end;
      script.statements.push(statement);
    } else if (field === 'functions') {
      const fn = functions[index];
      if (!fn) {
        continue;
      }
      result.push({
        start,
        end,
        fn,
        item: { kind: 'Function', name: fn.name },
        statements: program.functions[index].body?.statements ?? [],
      });
      script = undefined;
    } else if (field === 'imports') {
      result.push({ start, item: link('Import', program.imports[index]) });
      script = undefined;
    }
  }
  if (part === 1) {
    delete result.find((entry) => entry.fn === main).item.part;
  }
  return { result, part };
}

function declarations(program, view) {
  const functions = view.functions ?? [];
  const main = { kind: 'Function', name: 'main', body: view.main };
  if (view.mainParameters) {
    main.parameters = view.mainParameters;
  }
  const { result, part } = sections(program, functions, main);
  if (part && functions.some((fn) => fn.name === 'main')) {
    main.entry = true;
    for (const entry of result) {
      if (entry.fn === main) {
        entry.item.entry = true;
      }
    }
  }
  if (part || (view.main && !functions.some((fn) => fn.name === 'main'))) {
    functions.push(main);
    if (!part) {
      result.push({ item: { kind: 'Function', name: 'main' } });
    }
  }
  for (const fn of functions) {
    delete fn.comments;
    delete fn.blankAfter;
    if (fn.body?.statements) {
      fn.body.statements = fn.body.statements.filter(semantic);
    }
  }
  view.functions = functions;
  for (const key of [
    'main',
    'mainParameters',
    'mainComments',
    'comments',
    'imports',
  ]) {
    delete view[key];
  }
  return result;
}

// A branch or loop can have a layout of its own. Visit children first so
// their trivia never reappears next to the enclosing statement.
function nestedBlocks(source, view, events, inside = false) {
  const block = source.kind === 'Block';
  for (const [field, child] of Object.entries(view)) {
    if (source[field] && child && typeof child === 'object') {
      nestedBlocks(source[field], child, events, inside || block);
    }
  }
  if (!block || !inside || !events.length) {
    return;
  }
  const { start, end } = source.layout ?? {};
  if (!(start < end)) {
    return;
  }

  const local = takeEvents(events, start, end);
  if (!local.length) {
    return;
  }
  view.statements = view.statements.filter(semantic);
  const refs = source.statements.filter(semantic).map((statement, i) => ({
    start: statement.layout?.start,
    item: link('Statement', i + 1),
  }));
  view.layout = sequence([...refs, ...local]);
}

function takeEvents(events, start, end) {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (events[mid].start < start) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  let stop = low;
  while (events[stop]?.start < end) {
    stop++;
  }
  return events.splice(low, stop - low);
}

function arrange(program, view, events) {
  events.sort(order);
  if (events.length) {
    nestedBlocks(program, view, events);
  }
  const entries = declarations(program, view);
  const scopes = entries
    .filter(
      ({ fn, start, end }) => fn && start !== undefined && end !== undefined
    )
    .sort(order);
  const root = [...entries];
  let index = 0;
  for (const event of events) {
    while (index < scopes.length && scopes[index].end <= event.start) {
      index++;
    }
    const scope = scopes[index];
    if (scope && scope.start <= event.start) {
      scope.events ??= [];
      scope.events.push(event);
    } else {
      root.push(event);
    }
  }
  const offsets = new Map();
  for (const { fn, statements, item, events: local } of scopes) {
    const body = statements.filter(semantic);
    const offset = offsets.get(fn) ?? 0;
    offsets.set(fn, offset + body.length);
    if (local || item.part) {
      const refs = body.map((statement, i) => ({
        start: statement.layout?.start,
        item: link('Statement', offset + i + 1),
      }));
      fn.layout = [
        ...(fn.layout ?? []),
        ...(item.part ? [link('Part', item.part)] : []),
        ...sequence([...refs, ...(local ?? [])]),
      ];
    }
  }
  return sequence(root);
}

export function relativeLayout(program) {
  const view = materializeMeta(program, { syntax: 'ast' });
  const syntax = program.layout?.syntax;
  if (!syntax?.children) {
    return view;
  }
  const { style, events } = observe(program, syntax);
  view.style = style;
  if (program.kind === 'Program' && program.layout.references) {
    view.layout = arrange(program, view, events);
  } else {
    // Source-specific trees keep their grammar items and recovery nodes.
    for (const [index, item] of (view.items ?? []).entries()) {
      if (!semantic(item)) {
        continue;
      }
      if (item.kind === 'SourceItem') {
        delete item.start;
        delete item.end;
      }
      events.push({
        start: program.items[index].layout?.start ?? program.items[index].start,
        item: link('Item', index + 1),
      });
    }
    view.layout = sequence(events);
  }
  return view;
}
