// Typed adapter for dense own-property records. A spread copies the outer
// property list but shares nested lists and records. Preferred candidates
// point to the same objects as the list they were selected from.
export const runtime = `use std::{cell::RefCell, cmp::Ordering, rc::Rc};
pub type Record = Vec<(String, Value)>;
pub type Shared = Rc<RefCell<Record>>;
#[derive(Clone)]
pub enum Value {
    Null,
    Undefined,
    Boolean(bool),
    Text(String),
    Number(f64),
    List(Rc<RefCell<Vec<Value>>>),
    Record(Shared),
}
pub struct Ranking {
    pub candidates: Vec<Shared>,
    pub preferred: Vec<Shared>,
}
struct Key {
    id: String,
    matched: bool,
    bounds: [f64; 2],
    record: Shared,
}
fn field<'a>(record: &'a Record, name: &str) -> Option<&'a Value> {
    record.iter().find(|(key, _)| key == name).map(|(_, v)| v)
}
fn assign(record: &mut Record, name: &str, value: Value) {
    if let Some((_, current)) = record.iter_mut().find(|(key, _)| key == name) {
        *current = value;
    } else {
        record.push((name.into(), value));
    }
}`;

function observation(name, fields, js) {
  const { numerator: n, denominator: d, maximum, diagnostic } = fields;
  if (js) {
    return `function ${name}(observation) {
  if (observation === null || observation === undefined) {
    return undefined;
  }
  const { ${n}, ${d} } = observation;
  if (
    !Number.isInteger(${n}) ||
    !Number.isInteger(${d}) ||
    ${n} < 0 ||
    ${d} <= 0 ||
    ${d} > ${maximum} ||
    ${n} > ${d}
  ) {
    throw new Error('${diagnostic}');
  }
  return ${n} / ${d};
}`;
  }
  return `fn ${name}(observation: Option<&Value>) -> Result<Option<f64>, &'static str> {
    let invalid = "${diagnostic}";
    let row = match observation {
        None | Some(Value::Null | Value::Undefined) => return Ok(None),
        Some(Value::Record(row)) => row.borrow(),
        _ => return Err(invalid),
    };
    let Some(Value::Number(count)) = field(&row, "${n}") else { return Err(invalid) };
    let Some(Value::Number(total)) = field(&row, "${d}") else { return Err(invalid) };
    if count.fract() != 0.0 || total.fract() != 0.0 || *count < 0.0 ||
        *total <= 0.0 || *total > ${maximum}.0 || count > total {
        return Err(invalid);
    }
    Ok(Some(count / total))
}`;
}

// Inputs are finite and nonnegative. Preserve the sign of a negative
// zero during minimum selection and rounding.
function score(name, { context, diagnostic, evidence, scale }, js) {
  const calls = evidence
    .map(([fn, property]) =>
      js
        ? `    ${fn}(candidate.${property}),`
        : `        ${fn}(field(candidate, "${property}"))?,`
    )
    .join('\n');
  if (js) {
    return `function ${name}(candidate) {
  const { ${context} } = candidate;
  if (
    ${context} !== null &&
    ${context} !== undefined &&
    (!Number.isFinite(${context}) || ${context} < 0 || ${context} > 1)
  ) {
    throw new Error('${diagnostic}');
  }
  const evidence = [
${calls}
    ${context},
  ];
  return [0, 1].map(
    (bound) =>
      Math.round(
        Math.min(...evidence.map((value) => value ?? bound)) * ${scale}
      ) / ${scale}
  );
}`;
  }
  return `fn ${name}(candidate: &Record) -> Result<[f64; 2], &'static str> {
    let context = match field(candidate, "${context}") {
        None | Some(Value::Null | Value::Undefined) => None,
        Some(Value::Number(n)) if (0.0..=1.0).contains(n) => Some(*n),
        _ => return Err("${diagnostic}"),
    };
    let evidence = [
${calls}
        context,
    ];
    Ok([0.0, 1.0].map(|bound| {
        let mut minimum = 1.0;
        for value in evidence {
            let item = value.unwrap_or(bound);
            if item < minimum || (item == minimum && item.is_sign_negative()) {
                minimum = item;
            }
        }
        (minimum * ${scale}.0).round() / ${scale}.0
    }))
}`;
}

function ordering(name, { keys }, js, { match, bounds }) {
  const parts = keys.map(([direction, key], i) => {
    const [a, b] =
      direction === 'ascending' ? ['left', 'right'] : ['right', 'left'];
    const index = key === 'lower' ? 0 : 1;
    if (js) {
      const get = (side) =>
        key === 'match'
          ? `Number(${side}.${match})`
          : `${side}.${bounds}[${index}]`;
      return `    ${get(a)} - ${get(b)}`;
    }
    const clause =
      key === 'match'
        ? `${a}.matched.cmp(&${b}.matched)`
        : `${a}.bounds[${index}].partial_cmp(&${b}.bounds[${index}]).unwrap()`;
    return i ? `        .then_with(|| ${clause})` : `    ${clause}`;
  });
  if (js) {
    return `function ${name}(left, right) {
  return (
${parts.join(' ||\n')}
  );
}`;
  }
  return `fn ${name}(left: &Key, right: &Key) -> Ordering {
${parts.join('\n')}
}`;
}

function rank(
  name,
  {
    identifier: id,
    path,
    back,
    match,
    bounds,
    score,
    compare,
    tie,
    diagnostic,
  },
  js
) {
  const [first, second] =
    tie === 'ascending' ? ['left', 'right'] : ['right', 'left'];
  if (js) {
    return `export function ${name}(source, candidates, requiredType = []) {
  const identifiers = new Set();
  const ranked = [];
  for (const candidate of candidates) {
    if (
      typeof candidate.${id} !== 'string' ||
      !candidate.${id} ||
      /[^A-Za-z0-9_-]/.test(candidate.${id}) ||
      identifiers.has(candidate.${id}) ||
      !Array.isArray(candidate.${path}) ||
      candidate.${path}.length === 0 ||
      !Array.isArray(candidate.${back})
    ) {
      throw new Error('${diagnostic}');
    }
    identifiers.add(candidate.${id});
    if (requiredType.every((part, index) => candidate.${path}[index] === part)) {
      ranked.push({
        ...candidate,
        ${match}: candidate.${back}.includes(source),
        ${bounds}: ${score}(candidate),
      });
    }
  }
  ranked.sort(
    (left, right) =>
      ${compare}(left, right) ||
      (${first}.${id} < ${second}.${id} ? -1 : Number(${first}.${id} > ${second}.${id}))
  );
  return {
    candidates: ranked,
    preferred: ranked.filter(
      (candidate) => ${compare}(ranked[0], candidate) === 0
    ),
  };
}`;
  }
  return `pub fn ${name}(
    source: &str,
    candidates: &[Record],
    required_type: Option<&[&str]>,
) -> Result<Ranking, &'static str> {
    let invalid = "${diagnostic}";
    let mut identifiers = std::collections::HashSet::new();
    let mut ranked = Vec::new();
    for candidate in candidates {
        let Some(Value::Text(id)) = field(candidate, "${id}") else { return Err(invalid) };
        let Some(Value::List(path)) = field(candidate, "${path}") else { return Err(invalid) };
        let Some(Value::List(back)) = field(candidate, "${back}") else { return Err(invalid) };
        if id.is_empty() || !id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
            || !identifiers.insert(id) || path.borrow().is_empty() {
            return Err(invalid);
        }
        if !required_type.unwrap_or_default().iter().enumerate().all(|(i, part)| {
            matches!(path.borrow().get(i), Some(Value::Text(text)) if text == *part)
        }) {
            continue;
        }
        let matched = back.borrow().iter().any(|v| matches!(v, Value::Text(text) if text == source));
        let bounds = ${score}(candidate)?;
        let mut fields = candidate.clone();
        assign(&mut fields, "${match}", Value::Boolean(matched));
        let pair = bounds.map(Value::Number).to_vec();
        assign(&mut fields, "${bounds}", Value::List(Rc::new(RefCell::new(pair))));
        ranked.push(Key { id: id.clone(), matched, bounds, record: Rc::new(RefCell::new(fields)) });
    }
    ranked.sort_unstable_by(|left, right| ${compare}(left, right).then_with(|| ${first}.id.cmp(&${second}.id)));
    let mut preferred = Vec::new();
    for item in &ranked {
        if ${compare}(&ranked[0], item) != Ordering::Equal {
            break;
        }
        preferred.push(item.record.clone());
    }
    Ok(Ranking { candidates: ranked.into_iter().map(|item| item.record).collect(), preferred })
}`;
}

export const operations = new Map([
  ['bounded-frequency', observation],
  ['minimum-confidence', score],
  ['evidence-order', ordering],
  ['rank-by-prefix', rank],
]);
