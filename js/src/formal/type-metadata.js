import { sourceTokens } from './rattle-macros.js';
import { readType, typeText } from './rattle-types.js';
// Keep application-defined types and declaration annotations through the
// shared representation. Framework-specific rewrites can inspect the same
// annotation expressions as calls in the body.
import systemTargets from '../../../data/system-targets.json' with { type: 'json' };
import { systemMetaTypes, systemRustTypes } from '../meta/io.js';
import { functionType } from '../meta/callables.js';

export const rustIntegerType = /^[ui](?:8|16|32|64|128|size)$/u;

// References and generic smart pointers retain their target type, including
// the trait bounds of an unsizing conversion such as Box<dyn Any>.
export function rattleCastKind(target, next, nativeMethod) {
  if (target === '[') {
    return 'RattleArrayCast';
  }
  if (['fn', 'unsafe', 'for'].includes(target)) {
    return 'RattleFunctionCast';
  }
  if (
    target === '*' ||
    target === '&' ||
    (next === '<' && !rattleCastType(target))
  ) {
    return 'RattlePointerCast';
  }
  if (target === 'char' || (nativeMethod && /^[A-Z]/u.test(target))) {
    return 'RattleNamedCast';
  }
}

export function rattleCastType(target) {
  if (rustIntegerType.test(target)) {
    return 'integer';
  }
  if (target === 'f32' || target === 'f64') {
    return 'real';
  }
}

// Keep target spelling separate from the self-translated Rust operation map.
const nativeMetaTypes = new Map(
  Object.values(systemTargets).flatMap((types) =>
    Object.entries(types).map(([meta, type]) => [type, meta])
  )
);

export function nativeHandleType(id, meta) {
  return id === 'rust' ? systemRustTypes.get(meta) : systemTargets[id]?.[meta];
}

// Only recognize complete scalar signatures. Retain the source type for
// references, pointers or an unrecognized template argument.
const callbackScalars = new Map([
  ['int', 'integer'],
  ['bool', 'boolean'],
  ['double', 'real'],
  ['std :: string', 'text'],
]);

const dartScalars = new Map([
  ['int', 'integer'],
  ['bool', 'boolean'],
  ['double', 'real'],
  ['String', 'text'],
]);

const dScalars = new Map([
  ['int', 'integer'],
  ['long', 'integer'],
  ['bool', 'boolean'],
  ['double', 'real'],
  ['string', 'text'],
]);

function scalarCallback(signature, separator, scalars) {
  const [returns, list, extra] = signature.split(separator);
  if (list === undefined || extra !== undefined) {
    return undefined;
  }
  const result = returns === 'void' ? 'nothing' : scalars.get(returns);
  const types = list
    ? list
        .trim()
        .split(' , ')
        .map((t) => scalars.get(t))
    : [];
  return result && types.every(Boolean)
    ? functionType(types, result)
    : undefined;
}

// Only shared borrows. Match before removing qualifiers so a mutable
// borrow cannot be mistaken for a vector passed by value.
const sharedArrays = new Map([
  ['&[i64]', 'array'],
  ['&Vec<i64>', 'array'],
  ['&[String]', 'array<text>'],
  ['&Vec<String>', 'array<text>'],
  ['&[f64]', 'array<real>'],
  ['&Vec<f64>', 'array<real>'],
]);

// In Groovy the erased Closure type leaves the signature to inference.
// Only accept complete standard delegate signatures with scalar arguments.
export function prefixType(id, spelling) {
  const marker = { d: ' delegate (', dart: ' Function (' }[id];
  if (marker && spelling.includes(marker) && spelling.endsWith(' )')) {
    return (
      scalarCallback(
        spelling.slice(0, -2),
        marker,
        id === 'dart' ? dartScalars : dScalars
      ) ?? `source:${spelling}`
    );
  }
  if (id === 'groovy' && spelling === 'groovy . lang . Closure') {
    return undefined;
  }
  if (id === 'csharp') {
    if (spelling === 'System . Action') {
      return functionType([], 'nothing');
    }
    const match = /^System \. (Func|Action) < (.+) >$/u.exec(spelling);
    if (match) {
      const words = match[2].split(' , ');
      if (
        words.every((word) =>
          ['int', 'long', 'string', 'double', 'bool'].includes(word)
        )
      ) {
        const types = words.map(sourceType);
        const result = match[1] === 'Func' ? types.pop() : 'nothing';
        return functionType(types, result);
      }
    }
  }
  return sourceType(spelling);
}

// Map a source type spelling to a meta type.
export function sourceType(spelling) {
  if (spelling.startsWith('std :: function < ') && spelling.endsWith(' ) >')) {
    const signature = spelling.slice(
      'std :: function < '.length,
      -' ) >'.length
    );
    return (
      scalarCallback(signature, ' (', callbackScalars) ?? `source:${spelling}`
    );
  }
  if (spelling.trimStart().startsWith('&')) {
    const borrow = sharedArrays.get(spelling.replace(/\s+/gu, ''));
    if (borrow) {
      return borrow;
    }
  }
  return valueType(spelling);
}

function valueType(spelling) {
  // Rust's 'static lifetime is part of the type, unlike static storage.
  const words = spelling
    .replace(/^\s*&\s*'static\s+str\s*$/u, '&str')
    .replace(/\b(const|static|unsigned|signed|mut)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const systemType = words.includes('common_library')
    ? systemMetaTypes.get(
        words.replace(/^&\s*/u, '').replace(/\s*::\s*/gu, '::')
      )
    : nativeMetaTypes.get(words);
  if (systemType) {
    return systemType;
  }
  if (
    /^(?:ut_file_lines|[Ss]tring ?\[ ?\]|std ?:: ?vector ?< ?std ?:: ?string ?>|Vec ?< ?String ?>|(?:List|Array) ?< ?String ?>|Array ?\[ ?String ?\]|seq ?\[ ?string ?\]|String ?\( ?\)|array of String|\[ ?\] ?string|\[ ?String ?\])$/u.test(
      words
    )
  ) {
    return 'array<text>';
  }
  if (
    /^(std ?:: ?int64_t|int|long|long long|short|i8|i16|i32|i64|isize|u8|u16|u32|u64|usize|Int|Long|number|integer)$/.test(
      words
    )
  ) {
    return 'integer';
  }
  if (/^(char ?\*|std ?:: ?string|string|String|& ?str)$/.test(words)) {
    return 'text';
  }
  if (
    words === 'ut_file_bytes' ||
    /^((int|long|long long|Long|number|i64) ?\[ ?\]|std ?:: ?vector ?< ?(int|std ?:: ?int64_t) ?>|Vec ?< ?i64 ?>|IntArray|LongArray|\[ ?\] ?int|\[ ?Int ?\]|List ?< ?(int|Long|i64) ?>|Array ?\[ ?Long ?\]|seq ?\[ ?int ?\]|\[ ?(\d+ ?)?\] ?i64)$/.test(
      words
    )
  ) {
    return 'array';
  }
  if (
    /^(?:(?:double|Double|float|float64|f64)\[\]|\[\](?:float64|double)|\[Double\]|DoubleArray|(?:std::vector|Vec|List)<(?:double|Double|f64)>|(?:Array|seq|list)\[(?:Double|float)\]|\[\d*\]f64)$/.test(
      words.replace(/\s/g, '')
    )
  ) {
    return 'array<real>';
  }
  if (
    /^(double|float|f32|f64|float32|float64|Double|Float|Float64|Long_Float|real|Real)$/.test(
      words
    )
  ) {
    return 'real';
  }
  if (/^(bool|boolean|Bool|Boolean|BOOL)$/.test(words)) {
    return 'boolean';
  }
  if (/^(void|\(\)|Unit|Void)$/.test(words)) {
    return 'nothing';
  }
  if (words === '' || words === 'var' || words === 'auto') {
    return undefined;
  }
  return `source:${words}`;
}

function needsRattleType(type) {
  return /[('*=]|&.*&|\b(?:mut|pin|dyn)\b|<.*(?:\[|-)/u.test(type);
}

export function namedType(type, target, rattle = false) {
  if (rattle && needsRattleType(type)) {
    const tokens = Array.from(
      sourceTokens(type.slice('source:'.length)),
      ([word]) => ({ word })
    );
    const cursor = { pos: 0 };
    const written = typeText(readType(tokens, cursor));
    if (cursor.pos === tokens.length) {
      return written;
    }
  }
  const name = type
    .slice('source:'.length)
    .replace(/\s*([<>,[\]*.:])\s*/g, '$1');
  if (target === 'rust' && name.startsWith('[') && name.includes(';')) {
    return name.replaceAll(/\s*;\s*/gu, '; ');
  }
  if (target === 'rust' && /^&(?:\s*mut)?\[/u.test(name)) {
    return name.replace(/^&\s*mut\[/u, '&mut [');
  }
  if (['python', 'scala', 'go'].includes(target)) {
    return name.replaceAll('<', '[').replaceAll('>', ']');
  }
  const brackets = [];
  return [...name]
    .map((char, index) => {
      if (char === '[') {
        const generic = name[index + 1] !== ']';
        brackets.push(generic);
        return generic ? '<' : '[';
      }
      return char === ']' && brackets.pop() ? '>' : char;
    })
    .join('');
}

export const withTypeMetadata = (Base) =>
  class extends Base {
    metadataType(kind) {
      return this.id === 'python' && !kind?.startsWith('source:')
        ? ({
            integer: 'int',
            text: 'str',
            boolean: 'bool',
            nothing: 'None',
            real: 'float',
            array: 'list[int]',
            'array<real>': 'list[float]',
          }[kind] ?? 'object')
        : this.type(kind);
    }

    signature(item) {
      const annotations = (parameter) =>
        (parameter.annotations ?? []).map((value) =>
          this.expression(value.expression)
        );
      const hasMetadata =
        item.annotations?.length ||
        item.returnType?.startsWith('source:') ||
        item.parameters.some(
          (value) =>
            value.annotations?.length || value.type?.startsWith('source:')
        );
      if (!hasMetadata) {
        return super.signature(item);
      }
      if (this.id === 'python') {
        const parameters = item.parameters.map((parameter) => {
          let type = this.metadataType(parameter.type);
          const metadata = annotations(parameter);
          if (metadata.length) {
            this.uses.add('typing');
            type = `Annotated[${type}, ${metadata.join(', ')}]`;
          }
          return `${parameter.name}: ${this.quote(type)}`;
        });
        return `def ${item.name}(${parameters.join(', ')}) -> ${this.quote(this.metadataType(item.returnType))}`;
      }
      if (['java', 'kotlin'].includes(this.id)) {
        const parameters = item.parameters.map((parameter) => {
          const prefix = annotations(parameter)
            .map((value) => `@${value} `)
            .join('');
          const type = this.type(parameter.type);
          return `${prefix}${this.id === 'java' ? `${type} ${parameter.name}` : `${parameter.name}: ${type}`}`;
        });
        const returns = this.type(item.returnType);
        return this.id === 'java'
          ? `static ${returns} ${item.name}(${parameters.join(', ')})`
          : `fun ${item.name}(${parameters.join(', ')}): ${returns}`;
      }
      if (
        item.annotations?.length ||
        item.parameters.some((parameter) => parameter.annotations?.length)
      ) {
        throw new Error(`Annotations need a framework mapping for ${this.id}`);
      }
      return super.signature(item);
    }
  };
