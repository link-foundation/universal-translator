// Layout is orthogonal to meaning. Non-enumerable accessors keep tokens
// out of semantic walkers and equality checks. materializeMeta exposes a
// plain, serializable representation when a client wants the layout data.
import {
  sourceOrigin,
  commentOrigins,
  inheritOrigin,
  sourceLocator,
  trackComments,
  withOrigin,
} from '../translation/source-origins.js';
import { reconstructConcrete } from '../translation/concrete-syntax.js';
import { sourceSyntax } from '../translation/source-syntax.js';
import { byteOffsets } from '../translation/source-spans.js';

// Keep display ranges separate from translation spans. Line readers can
// lift one statement from several instructions that do not form one span.
const lineBounds = new WeakMap();

// Match SourceLocator::line in Rust. Count indentation and trailing space
// in the next line's offset, but exclude them from this statement's range.
function statementLines(source) {
  const offsets = byteOffsets(source);
  let at = 0;
  return source.split('\n').map((line) => {
    const text = line.trimEnd();
    const start = offsets[at + text.length - text.trimStart().length];
    const end = offsets[at + text.length];
    at += line.length + 1;
    return { start, end };
  });
}

function bounds(origin) {
  const spans = origin?.covered ?? origin?.spans;
  return spans?.length
    ? { start: spans[0][0], end: spans.at(-1)[1] }
    : lineBounds.get(origin);
}

function boundsOfBlock(block) {
  const first = bounds(sourceOrigin(block.statements?.[0]));
  const last = bounds(sourceOrigin(block.statements?.at(-1)));
  return first && last ? { start: first.start, end: last.end } : undefined;
}

function reference(field, index, item, origin) {
  const range =
    bounds(origin) ??
    bounds(sourceOrigin(item)) ??
    (item?.kind === 'Block' ? boundsOfBlock(item) : undefined);
  return {
    kind: 'LayoutReference',
    field,
    ...(index === undefined ? {} : { index }),
    ...range,
  };
}

// Imports are strings in the grouped view. Their grammar productions
// still carry the byte ranges of the original declarations.
function importRanges(value, syntax) {
  if (!value.imports?.length || !syntax?.productions) {
    return [];
  }
  const found = syntax.productions.filter((p) => p.concept === 'Import');
  return found.length === value.imports.length
    ? found.map(({ start, end }) => ({ covered: [[start, end]] }))
    : [];
}

// Lifted functions may have no span of their own. Use the first known
// declaration comment to order the group without assigning its byte range
// to a function or moving undocumented siblings past it.
function functionGroupStart(value) {
  for (const fn of value.functions ?? []) {
    for (const origin of commentOrigins(fn.comments)) {
      const first = bounds(origin);
      if (first) {
        return first.start;
      }
    }
  }
}

function references(value, syntax) {
  const result = [];
  for (const [key, child] of Object.entries(value)) {
    if (key === 'layout') {
      continue;
    }
    if (value.kind === 'Program' && key === 'main' && child?.statements) {
      for (const [i, item] of child.statements.entries()) {
        result.push(reference('main.statements', i, item));
      }
    } else if (Array.isArray(child)) {
      const origins =
        key === 'imports' ? importRanges(value, syntax) : commentOrigins(child);
      child.forEach((item, i) => {
        if (
          item?.kind ||
          ['comments', 'mainComments', 'imports'].includes(key)
        ) {
          result.push(reference(key, i, item, origins[i]));
        }
      });
    } else if (child?.kind) {
      result.push(reference(key, undefined, child));
    }
  }
  const groupStart =
    value.kind === 'Program' ? functionGroupStart(value) : undefined;
  const position = (ref) =>
    ref.start ??
    (ref.field === 'functions' ? groupStart : undefined) ??
    Infinity;
  return result.sort((a, b) => position(a) - position(b));
}

function nodeLayout() {
  const refs = references(this);
  const positioned = refs.filter((ref) => ref.start !== undefined);
  const origin = bounds(sourceOrigin(this));
  const inherited = positioned.length
    ? {
        start: positioned[0].start,
        end: Math.max(...positioned.map((ref) => ref.end)),
      }
    : {};
  return { kind: 'Layout', ...(origin ?? inherited), references: refs };
}
function attach(item, record) {
  if (!item || typeof item !== 'object') {
    return;
  }
  if (Array.isArray(item)) {
    item.forEach((child) => attach(child, record));
    return;
  }
  if (
    item.kind &&
    !Object.hasOwn(item, 'layout') &&
    Object.isExtensible(item)
  ) {
    Object.defineProperty(item, 'layout', {
      get: nodeLayout,
      configurable: true,
    });
  }
  record(sourceOrigin(item));
  for (const key of ['comments', 'mainComments']) {
    commentOrigins(item[key]).forEach(record);
  }
  Object.values(item).forEach((child) => attach(child, record));
}

export function retainLayout(program, source, language, syntax) {
  let lines;
  attach(program, (origin) => {
    if (
      !origin?.lines?.length ||
      source === undefined ||
      origin.source !== source ||
      origin.spans !== undefined ||
      origin.covered?.length
    ) {
      return;
    }
    lines ??= statementLines(source);
    const first = lines[origin.lines[0]];
    const last = lines[origin.lines.at(-1)];
    if (first && last) {
      lineBounds.set(origin, {
        start: first.start,
        end: last.end,
      });
    }
  });
  // The parser knows the base grammar. Retain the requested edition too.
  let concrete =
    syntax && language.startsWith(`${syntax.language}@`)
      ? { ...syntax, language }
      : syntax;
  Object.defineProperty(program, 'layout', {
    configurable: true,
    get() {
      concrete ??= sourceSyntax(source, language, program);
      return {
        kind: 'Layout',
        start: 0,
        end: concrete.end,
        syntax: concrete,
        references: references(program, concrete),
      };
    },
  });
  return program;
}

function section(program, field) {
  return field === 'main.statements' ? program.main.statements : program[field];
}

function ordered(program) {
  const rest = { ...program };
  delete rest.main;
  const refs = program.layout?.references ?? references(program);
  const items = refs.map(({ field, index, start, end }) => {
    const list = section(program, field);
    const item = {
      kind: 'SourceItem',
      field,
      value: index === undefined ? list : list[index],
    };
    if (index !== undefined) {
      item.index = index;
    }
    if (start !== undefined) {
      Object.assign(item, { start, end });
    }
    if (field !== 'main.statements') {
      delete rest[field];
    }
    return item;
  });
  return { ...rest, kind: 'SequenceProgram', items };
}

// Grouped comments are strings. Only their parent's layout survives JSON,
// and identical text can occur at several different byte offsets.
function restoreComments(tree, references, locate) {
  if (!Array.isArray(references)) {
    return;
  }
  for (const key of ['comments', 'mainComments']) {
    const texts = tree[key];
    if (
      !Array.isArray(texts) ||
      !texts.length ||
      commentOrigins(texts).length
    ) {
      continue;
    }
    const positions = new Array(texts.length);
    for (const ref of references) {
      if (
        ref?.field === key &&
        Number.isInteger(ref.index) &&
        ref.index >= 0 &&
        ref.index < texts.length
      ) {
        positions[ref.index] = locate(ref.start, ref.end);
      }
    }
    trackComments(texts, positions);
  }
}

function copy(tree, include, locate) {
  if (!tree || typeof tree !== 'object') {
    return tree;
  }
  if (Array.isArray(tree)) {
    return tree.map((item) => copy(item, include, locate));
  }
  const result = {};
  for (const [key, value] of Object.entries(tree)) {
    if (key !== 'layout') {
      Object.defineProperty(result, key, {
        value: copy(value, include, locate),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  if (include) {
    const { layout } = tree;
    if (layout) {
      result.layout = layout;
    }
  }
  inheritOrigin(result, tree);
  if (locate && tree.layout?.kind === 'Layout') {
    const { start, end, references } = tree.layout;
    if (!sourceOrigin(result)) {
      withOrigin(result, locate(start, end));
    }
    restoreComments(result, references, locate);
  }
  return result;
}

// Both views use the same CST. The sequence owns each source item
// exactly once, in source order. The dictionary retains typed lists.
export function materializeMeta(
  program,
  { representation = 'dictionary', syntax = 'cst' } = {}
) {
  if (!['dictionary', 'sequence'].includes(representation)) {
    throw new Error(`Unknown Meta representation ${representation}`);
  }
  if (!['cst', 'ast'].includes(syntax)) {
    throw new Error(`Unknown syntax mode ${syntax}`);
  }
  if (representation === 'dictionary' || program.kind !== 'Program') {
    return copy(program, syntax === 'cst');
  }
  const sequence = copy(ordered(program), syntax === 'cst');
  if (syntax === 'cst') {
    sequence.layout = {
      ...program.layout,
      references: sequence.items.map(({ start, end }, index) => ({
        kind: 'LayoutReference',
        field: 'items',
        index,
        start,
        end,
      })),
    };
  } else {
    for (const item of sequence.items) {
      delete item.start;
      delete item.end;
    }
  }
  return sequence;
}

export function dictionaryMeta(meta) {
  if (meta.kind !== 'SequenceProgram') {
    if (!Object.prototype.propertyIsEnumerable.call(meta, 'layout')) {
      return meta;
    }
    // JSON retains the byte ranges but loses the parser's weak origin map.
    // Recover positions on the copy. Edits to the saved nodes take priority
    // over the original text, which is never parsed a second time.
    const syntax = meta.layout?.syntax;
    const locate =
      meta.kind === 'SourceProgram' && syntax?.unit === 'utf8'
        ? sourceLocator(reconstructConcrete(syntax), 'utf8')
        : undefined;
    return copy(meta, false, locate);
  }
  const { items, ...rest } = copy(meta, false);
  const program = {
    ...rest,
    kind: 'Program',
    comments: [],
    imports: [],
    functions: [],
    main: { kind: 'Block', statements: [] },
  };
  for (const { field, index, value } of items) {
    if (field === 'main.statements') {
      program.main.statements.push(value);
      continue;
    }
    if (index === undefined) {
      Object.defineProperty(program, field, {
        value,
        enumerable: true,
        configurable: true,
      });
      continue;
    }
    if (!Object.hasOwn(program, field)) {
      Object.defineProperty(program, field, {
        value: [],
        enumerable: true,
        configurable: true,
      });
    }
    program[field].push(value);
  }
  return program;
}
