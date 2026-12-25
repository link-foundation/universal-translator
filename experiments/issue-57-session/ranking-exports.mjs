// Read the variable operands of a closed ranking pipeline. Full emission
// back to the input language checks all guards, operations, scope, order,
// field uses and diagnostic syntax before considering a translation.
import { readModules, formatModules } from './module-links.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { references, reference } from '../../js/src/meta/links.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { operations, runtime } from './ranking-operations.mjs';

const link = (id, ...values) =>
  new Link(
    id,
    values.map((v) => (typeof v === 'string' ? new Link(v) : v))
  );
const unique = (items) => new Set(items).size === items.length;
const direction = (side) => (side === 'left' ? 'ascending' : 'descending');
const role = (index) =>
  index === undefined ? 'match' : index === 0 ? 'lower' : 'upper';
const spelling = (id, js) => spellName(id, js ? 'camel' : 'snake');
const bindings = new Set(['name', 'compare', 'score']);
const reserved = new Set(
  'field assign context candidate candidates ranked bounds source left right matched identifiers invalid id path back fields required-type record evidence preferred item part value pair then undefined'.split(
    ' '
  )
);
function check(ok) {
  if (!ok) {
    throw new SyntaxError('Unsupported ranking operation');
  }
}
function binding(name) {
  const id = neutralName(name);
  check(
    !reserved.has(id) &&
      [false, true].every(
        (js) =>
          portableRecordName(spelling(id, js)) &&
          neutralName(spelling(id, js)) === id
      )
  );
  return id;
}
function property(key) {
  check(
    /^[a-z][A-Za-z0-9]*$/u.test(key) && !Object.hasOwn(Object.prototype, key)
  );
  return key;
}

const thrown = (node) => node.consequent.body[0].argument.arguments[0].value;
const declaration = (node) => node.declarations[0];
function terms(node) {
  const parts = [];
  let at = node;
  while (at.type === 'LogicalExpression') {
    parts.push(at.right);
    at = at.left;
  }
  return [at, ...parts.reverse()];
}
function jsObservation(body) {
  const [numerator, denominator] = declaration(body[1]).id.properties.map(
    (p) => p.key.name
  );
  const maximum = terms(body[2].test)[4].right.value;
  return {
    id: 'bounded-frequency',
    numerator,
    denominator,
    maximum,
    diagnostic: thrown(body[2]),
  };
}

function jsScore(body) {
  const context = declaration(body[0]).id.properties[0].key.name;
  const evidence = declaration(body[2])
    .init.elements.slice(0, -1)
    .map((call) => [call.callee.name, call.arguments[0].property.name]);
  const scale = body[3].argument.arguments[0].body.right.value;
  return {
    id: 'minimum-confidence',
    context,
    evidence,
    scale,
    diagnostic: thrown(body[1]),
  };
}

function jsOrder(body) {
  const keys = terms(body[0].argument).map(({ left }) => {
    if (left.type === 'CallExpression') {
      return [direction(left.arguments[0].object.name), 'match'];
    }
    return [direction(left.object.object.name), role(left.property.value)];
  });
  return { id: 'evidence-order', keys };
}

function jsRank(body) {
  const [guard, , filter] = body[2].body.body;
  const identifier = terms(guard.test)[0].left.argument.property.name;
  const path = filter.test.arguments[0].body.left.object.property.name;
  const [, matched, confidence] =
    filter.consequent.body[0].expression.arguments[0].properties;
  const comparison = body[3].expression.arguments[0].body;
  return {
    id: 'rank-by-prefix',
    identifier,
    path,
    back: matched.value.callee.object.property.name,
    match: matched.key.name,
    bounds: confidence.key.name,
    score: confidence.value.callee.name,
    compare: comparison.left.callee.name,
    tie: direction(comparison.right.test.left.object.name),
    diagnostic: thrown(guard),
  };
}

function jsItem(body) {
  const [declaration] = parseModule(body, 'rank.js').program.body;
  const fn = declaration.declaration ?? declaration;
  const read = [
    undefined,
    fn.body.body[0].type === 'IfStatement' ? jsObservation : jsScore,
    jsOrder,
    jsRank,
  ][fn.params.length];
  return { name: fn.id.name, ...read(fn.body.body) };
}

function rustRank(body) {
  const [identifier, path, back] = Array.from(
    body.matchAll(/field\(candidate, "(\w+)"\)/gu),
    (m) => m[1]
  );
  const [match, bounds] = Array.from(
    body.matchAll(/assign\(&mut fields, "(\w+)"/gu),
    (m) => m[1]
  );
  const score = /let bounds = (\w+)\(candidate\)/u.exec(body)[1];
  const [, compare, side] =
    /\|left, right\| (\w+)\(left, right\)\.then_with\(\|\| (left|right)\.id/u.exec(
      body
    );
  return {
    id: 'rank-by-prefix',
    identifier,
    path,
    back,
    match,
    bounds,
    score,
    compare,
    tie: direction(side),
  };
}

function rustItem(body) {
  const [, name, argument] = /^(?:pub )?fn (\w+)\(\s*(\w+):/u.exec(body);
  if (argument === 'left') {
    const keys = Array.from(
      body.matchAll(
        /(left|right)\.(?:matched\.cmp|bounds\[([01])\]\.partial_cmp)/gu
      ),
      ([, side, index]) => [
        direction(side),
        role(index === undefined ? undefined : Number(index)),
      ]
    );
    return { name, id: 'evidence-order', keys };
  }
  const diagnostic = /(?:let invalid = |return Err\()"([^"]+)"/u.exec(body)[1];
  if (argument === 'source') {
    return { name, ...rustRank(body), diagnostic };
  }
  if (argument === 'observation') {
    const [numerator, denominator] = Array.from(
      body.matchAll(/field\(&row, "(\w+)"\)/gu),
      (m) => m[1]
    );
    const maximum = Number(/\*total > (\d+)\.0/u.exec(body)[1]);
    return {
      name,
      id: 'bounded-frequency',
      numerator,
      denominator,
      maximum,
      diagnostic,
    };
  }
  const context = /match field\(candidate, "(\w+)"\)/u.exec(body)[1];
  const evidence = Array.from(
    body.matchAll(/(\w+)\(field\(candidate, "(\w+)"\)\)\?/gu),
    (m) => m.slice(1)
  );
  const scale = Number(/minimum \* (\d+)\.0/u.exec(body)[1]);
  return {
    name,
    id: 'minimum-confidence',
    context,
    evidence,
    scale,
    diagnostic,
  };
}

function field(key, value) {
  if (bindings.has(key)) {
    return link(key, binding(value));
  }
  if (key === 'evidence') {
    return link(
      key,
      ...value.map(([fn, slot]) =>
        link('observation', binding(fn), property(slot))
      )
    );
  }
  if (key === 'keys') {
    return link(key, ...value.map(([order, part]) => link(order, part)));
  }
  if (key === 'scale' || key === 'maximum') {
    check(Number.isSafeInteger(value) && value > 0);
    return link(key, String(value));
  }
  if (key === 'diagnostic') {
    check(/^[A-Za-z][A-Za-z0-9 ,._-]*$/u.test(value));
    return link(key, value);
  }
  return link(key, property(value));
}

function item(block, js) {
  const lines = block.split('\n');
  const docs = [];
  const prefix = js ? '// ' : '/// ';
  while (lines[0]?.startsWith(prefix)) {
    docs.push(lines.shift().slice(prefix.length));
  }
  const { id, ...attributes } = (js ? jsItem : rustItem)(lines.join('\n'));
  const fields = Object.entries(attributes).map(([k, v]) => field(k, v));
  if (docs.length) {
    fields.unshift(link('documentation', ...docs));
  }
  return link(id, ...fields);
}

function decode({ id, values }, js) {
  const fields = { id };
  for (const { id: key, values: parts } of values) {
    if (key === 'documentation') {
      fields[key] = references(parts);
    } else if (key === 'keys') {
      fields[key] = parts.map((part) => [part.id, reference(part.values)]);
    } else if (key === 'evidence') {
      fields[key] = parts.map((part) => {
        const [fn, slot] = references(part.values);
        return [spelling(fn, js), slot];
      });
    } else {
      fields[key] = bindings.has(key)
        ? spelling(reference(parts), js)
        : reference(parts);
    }
  }
  return fields;
}

function resolve(items) {
  const all = (id) => items.filter((item) => item.id === id);
  const one = (id) => {
    const matches = all(id);
    check(matches.length === 1);
    return matches[0];
  };
  const observations = all('bounded-frequency');
  const score = one('minimum-confidence');
  const order = one('evidence-order');
  const rank = one('rank-by-prefix');
  check(unique(items.map((item) => item.name)));
  check(
    rank.score === score.name &&
      rank.compare === order.name &&
      unique([rank.identifier, rank.path, rank.back, rank.match, rank.bounds])
  );
  const names = new Set(observations.map((o) => o.name));
  const calls = new Set(score.evidence.map(([fn]) => fn));
  check(calls.size && isDeepStrictEqual(names, calls));
  check(order.keys.length && unique(order.keys.map(([, key]) => key)));
  check(
    portableRecordName(score.context) &&
      !['candidate', 'evidence', 'undefined'].includes(score.context) &&
      !names.has(score.context)
  );
  for (const { numerator, denominator } of observations) {
    check(
      numerator !== denominator &&
        [numerator, denominator].every(
          (name) =>
            portableRecordName(name) &&
            !['observation', 'undefined'].includes(name)
        )
    );
  }
  return rank;
}

function emit(meta, js) {
  const items = readModules(meta)[0].values.map((item) => decode(item, js));
  const rank = resolve(items);
  const blocks = js ? [] : [runtime];
  for (const item of items) {
    const docs = (item.documentation ?? [])
      .map((line) => `${(js ? '// ' : '/// ') + line}\n`)
      .join('');
    blocks.push(docs + operations.get(item.id)(item.name, item, js, rank));
  }
  return `${blocks.join('\n\n')}\n`;
}

function read(source, js) {
  const blocks = source.slice(0, -1).split('\n\n');
  if (!js) {
    check(blocks.shift() === runtime);
  }
  const tree = [link('module', ...blocks.map((block) => item(block, js)))];
  const meta = formatModules(tree);
  check(
    isDeepStrictEqual(readModules(meta), tree) && emit(meta, js) === source
  );
  return meta;
}

export function translateRankingModule(source, language) {
  const js = language === 'javascript';
  if (
    !(js
      ? source.includes('Number.isInteger(') && source.includes('.sort(')
      : language === 'rust' && source.startsWith(runtime)) ||
    !source.isWellFormed() ||
    /[\r\u2028\u2029]/u.test(source) ||
    !source.endsWith('\n')
  ) {
    return;
  }
  try {
    const meta = read(source, js);
    const output = emit(meta, !js);
    check(read(output, !js) === meta);
    parseModule(js ? source : output, 'rank.js');
    return { meta, output, profile: 'evidence-ranking' };
  } catch {
    return undefined;
  }
}
