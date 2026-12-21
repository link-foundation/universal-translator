// Track only the distinctions needed by the independent fixture spellings.
// Python '+' is overloaded. Follow text values through local bindings, calls
// and dense arrays before choosing a concatenation operator in Lua or PHP.
const primitive = {
  'read-file': 'text',
  'read-character': 'text',
  'read-line': 'text',
  'real-path': 'text',
  'list-directory': 'texts',
  'read-file-lines': 'texts',
  'process-arguments': 'texts',
  'format-text': 'text',
  join: 'text',
  text: 'text',
};
const results = {
  'scalar-at': 'text',
  'scalar-slice': 'text',
  'scalar-characters': 'texts',
  'format-integer-radix': 'text',
  'parse-integer-radix': 'wide',
};
const isFunction = (key) =>
  key === 'function' || key === 'function-without-parameters';

export function recipeTypes(rows) {
  const params = new Map();
  for (const [, key, a] of rows) {
    if (isFunction(key)) {
      params.set(a.name[1], a.parameters?.[1] ?? []);
    }
  }
  let readsText = false;
  const types = new WeakMap();
  const bindings = new Map();
  const forward = new Set();
  const seen = new Set();
  let scope;
  const binding = (name, owner = scope) => `${owner}/${name[1]}`;
  function record(id, type) {
    if (type && !bindings.has(id)) {
      bindings.set(id, type);
    }
  }
  function call(a) {
    const name = a.callee[1];
    if (params.has(name) && !seen.has(name)) {
      forward.add(name);
    }
    const args = a.arguments?.[1] ?? [];
    params
      .get(name)
      ?.forEach((param, i) => record(binding(param, name), types.get(args[i])));
    return Object.hasOwn(results, name) ? results[name] : bindings.get(name);
  }
  function arrayType(elements) {
    return elements.some((term) => types.get(term) === 'text')
      ? 'texts'
      : undefined;
  }
  function infer([key, a]) {
    if (Object.hasOwn(primitive, key)) {
      return primitive[key];
    }
    switch (key) {
      case 'name':
      case 'literal-name':
        return bindings.get(binding([key, a]));
      case 'number':
        return /^-?\d+$/u.test(a) ? 'integer' : 'real';
      case 'add':
        return [types.get(a.left), types.get(a.right)].includes('text')
          ? 'text'
          : undefined;
      case 'array':
        return arrayType(a.elements[1]);
      case 'new-array':
        return arrayType([a.fill]);
      case 'element':
        return types.get(a.array) === 'texts' ? 'text' : undefined;
      case 'call':
      case 'call-without-arguments':
        return call(a);
      default:
        return undefined;
    }
  }
  function visit(term) {
    const [key, args] = term;
    readsText ||= [
      'read-character',
      'read-line',
      'read-file',
      'read-file-lines',
    ].includes(key);
    if (typeof args === 'object') {
      Object.values(args).forEach(visit);
    }
    const type = infer(term);
    if (type) {
      types.set(term, type);
    }
  }
  function statement([indent, key, a]) {
    if (!indent) {
      scope = '';
    }
    if (isFunction(key)) {
      scope = a.name[1];
      seen.add(scope);
      return;
    }
    Object.values(a).forEach(visit);
    if (key === 'declare' || key === 'assign') {
      record(binding(a.name), types.get(a.value));
    }
    if (key === 'return-value') {
      record(scope, types.get(a.value));
    }
    if (
      (key === 'set-element' || key === 'array-append') &&
      types.get(a.value) === 'text'
    ) {
      record(binding(a.name ?? a.array), 'texts');
    }
  }
  // Dependencies can point backwards from a call to a parameter or an
  // element store to a subsequent read in an earlier loop body.
  let previous;
  do {
    previous = bindings.size;
    rows.forEach(statement);
  } while (previous !== bindings.size);
  return { forward, readsText, typeOf: (term) => types.get(term) };
}
