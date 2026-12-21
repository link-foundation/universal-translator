// Flatten a closed object parameter into ordinary parameters. Only
// integer literals may change position, so argument evaluation is stable.
import rules from '../../../data/runtime/named-parameters.json' with { type: 'json' };
import { SyntaxError } from '../translation/source-syntax.js';
import { boundary, emit, match } from './token-pattern.js';

function reject(token) {
  throw new SyntaxError(
    'Unsupported named parameter binding or escape',
    token.line
  );
}

function integer(token) {
  return token?.type === 'number' && /^[0-9]+$/u.test(token.value);
}

function symbol(token, value) {
  return token?.type === 'symbol' && token.value === value;
}

function fieldsAt(tokens, index, syntax, language) {
  const fields = new Map();
  let end = index;
  for (;;) {
    const field = match(tokens, end, syntax.field)?.$field;
    if (!field || fields.has(field.value)) {
      return undefined;
    }
    end += syntax.field.length;
    let fallback = language === 'go' ? '0' : undefined;
    if (language === 'javascript' && symbol(tokens[end], '=')) {
      if (!integer(tokens[end + 1])) {
        return undefined;
      }
      fallback = tokens[end + 1].value;
      end += 2;
    }
    fields.set(field.value, { field, fallback });
    if (!symbol(tokens[end], syntax.separator[0])) {
      return { fields, end };
    }
    end++;
  }
}

function signature(tokens, start, syntax, language) {
  const first = match(tokens, start, syntax.start);
  if (!first) {
    return undefined;
  }
  const members = fieldsAt(
    tokens,
    start + syntax.start.length,
    syntax,
    language
  );
  const last = members && match(tokens, members.end, syntax.end);
  if (!last || first.$type?.value !== last.$type?.value) {
    return undefined;
  }
  const bindings = { ...first, ...last };
  const id = bindings.$fn.value;
  const type = bindings.$type?.value;
  const object = bindings.$object?.value;
  const fields = members.fields;
  if (
    fields.has(id) ||
    (type &&
      (fields.has(type) || id === type || id === object || type === object))
  ) {
    reject(tokens[start]);
  }
  return {
    start,
    end: members.end + syntax.end.length,
    bindings,
    fields,
    id,
    type,
    object,
  };
}

function declarations(tokens, syntax, language) {
  const declarations = new Map();
  const names = new Map();
  for (const [pos, token] of tokens.entries()) {
    if (token.value !== syntax.start[0] || !boundary(tokens[pos - 1])) {
      continue;
    }
    const spec = signature(tokens, pos, syntax, language);
    if (!spec) {
      continue;
    }
    declarations.set(pos, spec);
    for (const key of [spec.id, spec.type]) {
      if (key) {
        if (names.has(key)) {
          reject(token);
        }
        names.set(key, spec);
      }
    }
  }
  return { declarations, names };
}

function header(out, tokens, rule, spec) {
  const { start, end, bindings, fields } = spec;
  emit(out, rule.head, bindings, tokens[start], bindings.$fn);
  let comma = '';
  for (const { field } of fields.values()) {
    emit(out, comma + rule.parameter, { $field: field }, field, field);
    comma = ', ';
  }
  emit(out, rule.body, bindings, tokens[end - 2], tokens[end - 1]);
}

// Typed callers supply a struct. Erase it only when every use of
// the parameter is a projection and no local can capture a field name.
function projection(tokens, i, fields) {
  const token = tokens[i];
  const field = tokens[i + 2];
  if (
    !symbol(tokens[i + 1], '.') ||
    field?.type !== 'name' ||
    !fields.has(field.value)
  ) {
    reject(token);
  }
  return {
    ...field,
    rawSpan:
      token.rawSpan && field.rawSpan
        ? [token.rawSpan[0], field.rawSpan[1]]
        : undefined,
  };
}

function functionBody(out, tokens, spec, names) {
  const { object, fields } = spec;
  let depth = 1;
  for (let i = spec.end; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'symbol') {
      if (token.value === '{') {
        depth++;
      } else if (token.value === '}' && --depth === 0) {
        out.push(token);
        return i;
      }
    }
    if (token.type === 'name' && token.value === object) {
      out.push(projection(tokens, i, fields));
      i += 2;
    } else {
      if (
        (token.type === 'name' &&
          (fields.has(token.value) || names.has(token.value))) ||
        (token.type === 'text' && token.style && token.style !== 'plain')
      ) {
        reject(token);
      }
      out.push(token);
    }
  }
  reject(tokens[spec.start]);
}

function keyedValues(tokens, pos, start, fields) {
  const values = new Map();
  let i = start;
  while (!symbol(tokens[i], '}')) {
    const key = tokens[i];
    if (
      key?.type !== 'name' ||
      !fields.has(key.value) ||
      values.has(key.value) ||
      !symbol(tokens[i + 1], ':') ||
      !integer(tokens[i + 2])
    ) {
      reject(tokens[pos]);
    }
    values.set(key.value, tokens[i + 2].value);
    i += 3;
    if (!symbol(tokens[i], ',')) {
      break;
    }
    i++;
  }
  if (!symbol(tokens[i], '}') || !symbol(tokens[i + 1], ')')) {
    reject(tokens[pos]);
  }
  return { values, i };
}

function call(out, tokens, pos, syntax, spec) {
  const head = match(tokens, pos, syntax.call);
  if (
    !head ||
    pos < spec.end ||
    head.$fn.value !== spec.id ||
    head.$type?.value !== spec.type ||
    tokens[pos - 1]?.value === '.'
  ) {
    reject(tokens[pos]);
  }
  const { values, i } = keyedValues(
    tokens,
    pos,
    pos + syntax.call.length,
    spec.fields
  );
  const args = [];
  for (const [key, { fallback }] of spec.fields) {
    const value = values.get(key) ?? fallback;
    if (value === undefined) {
      reject(tokens[pos]);
    }
    args.push(value);
  }
  emit(out, `$fn ( ${args.join(' , ')} )`, head, tokens[pos], tokens[i + 1]);
  return i + 1;
}

export function lowerNamedParameters(tokens, language) {
  const rule = rules[language];
  if (
    !rule ||
    !tokens.some(
      (t) => t.value === (language === 'javascript' ? 'function' : 'struct')
    )
  ) {
    return tokens;
  }
  const syntax = Object.fromEntries(
    Object.entries(rule).map(([key, value]) => [key, value.split(' ')])
  );
  const { declarations: definitions, names } = declarations(
    tokens,
    syntax,
    language
  );
  if (!definitions.size) {
    return tokens;
  }
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const spec = definitions.get(i);
    const callee = token.type === 'name' && names.get(token.value);
    if (spec) {
      header(out, tokens, rule, spec);
      i = spec.object ? functionBody(out, tokens, spec, names) : spec.end - 1;
    } else if (callee) {
      i = call(out, tokens, i, syntax, callee);
    } else {
      if (
        token.type === 'text' &&
        token.style &&
        token.style !== 'plain' &&
        [...names.keys()].some((key) => token.value.includes(key))
      ) {
        reject(token);
      }
      out.push(token);
    }
  }
  return out;
}
