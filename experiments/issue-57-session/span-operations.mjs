// Shared operation layouts. A $ marks a field. Repeated uses must
// resolve to the same spelling. Comments and declarations stay ordered.
const merge = {
  javascript: String.raw`export function $name($spans) {
  const result = [];
  for (const [start, end] of $spans.slice().sort(([a], [b]) => a - b)) {
    if (end <= start) {
      continue;
    }
    const last = result.at(-1);
    if (last && start $overlap last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      result.push([start, end]);
    }
  }
  return result;
}`,
  rust: String.raw`pub(crate) fn $name(mut $spans: Vec<$pair>) -> Vec<$pair> {
    $spans.sort_unstable();
    let mut result: Vec<$pair> = Vec::new();
    for (start, end) in $spans {
        if start >= end {
            continue;
        }
        if let Some(last) = result.last_mut().filter(|last| start $overlap last.1) {
            last.1 = last.1.max(end);
        } else {
            result.push((start, end));
        }
    }
    result
}`,
};
const subtract = {
  javascript: String.raw`export function $name($spans, $excluded) {
  const result = [];
  const cuts = $merge($excluded);
  for (const [start, end] of $spans) {
    let at = start;
    for (const [left, right] of cuts) {
      if (right <= at || left >= end) {
        continue;
      }
      if (left > at) {
        result.push([at, left]);
      }
      at = Math.max(at, right);
    }
    if (at < end) {
      result.push([at, end]);
    }
  }
  return result;
}`,
  rust: String.raw`pub(crate) fn $name($spans: &[$pair], $excluded: Vec<$pair>) -> Vec<$pair> {
    let cuts = $merge($excluded);
    let mut result = Vec::new();
    for &(start, end) in $spans {
        let mut at = start;
        for &(left, right) in &cuts {
            if right <= at || left >= end {
                continue;
            }
            if left > at {
                result.push((at, left));
            }
            at = at.max(right);
        }
        if at < end {
            result.push((at, end));
        }
    }
    result
}`,
};

function anonymous({ javascript, rust }) {
  return {
    javascript,
    rust: rust
      .replace('pub(crate)', 'pub')
      .replaceAll('$pair', '(usize, usize)'),
  };
}

// ECMAScript includes the BOM and excludes NEXT LINE. Keep the Unicode
// White_Space profile available for other sources that use trim_start().
function namedLines(ecmascript) {
  const whitespace = ecmascript ? String.raw`\s` : String.raw`\p{White_Space}`;
  const predicate = ecmascript
    ? String.raw`    // Match ECMAScript whitespace, including a BOM but excluding NEXT LINE.
    let space = |c: char| c == '\u{feff}' || (c != '\u{85}' && c.is_whitespace());
`
    : '';
  const trim = ecmascript ? 'trim_start_matches(space)' : 'trim_start()';
  return {
    javascript: String.raw`/** @returns {$record[]} */
export function $name($source) {
  const size = value => new TextEncoder().encode(value).length;
  let at = 0;
  return $source.split('\n').map(line => {
    const text = line.replace(/\r$/u, '');
    const result = {
      start: at,
      end: at + size(text),
      indent: size(/^${whitespace}*/u.exec(text)[0]),
    };
    at += size(line) + 1;
    return result;
  });
}`,
    rust: String.raw`pub(crate) fn $name($source: &str) -> Vec<$record> {
${predicate}    let mut at = 0;
    $source
        .split('\n')
        .map(|line| {
            let text = line.strip_suffix('\r').unwrap_or(line);
            let result = $record {
                start: at,
                end: at + text.len(),
                indent: text.len() - text.${trim}.len(),
            };
            at += line.len() + 1;
            result
        })
        .collect()
}`,
  };
}

export const operations = new Map([
  [
    'offset-pair',
    {
      javascript: String.raw`/** @typedef {[number, number]} $pair */`,
      rust: String.raw`pub(crate) type $pair = (usize, usize);`,
    },
  ],
  [
    'line-record',
    {
      javascript: String.raw`/** @typedef {{start: number, end: number, indent: number}} $record */`,
      rust: String.raw`pub(crate) struct $record {
    pub(crate) start: usize,
    pub(crate) end: usize,
    pub(crate) indent: usize,
}`,
    },
  ],
  ['merge-intervals', anonymous(merge)],
  ['subtract-intervals', anonymous(subtract)],
  [
    'merge-named-intervals',
    {
      rust: merge.rust,
      javascript: `/** @param {$pair[]} $spans */\n${merge.javascript}`,
    },
  ],
  [
    'subtract-named-intervals',
    {
      rust: subtract.rust,
      javascript: `/** @param {$pair[]} $spans @param {$pair[]} $excluded */\n${
        subtract.javascript
      }`,
    },
  ],
  [
    'utf16-byte-offsets',
    {
      javascript: String.raw`export function $name($source) {
  const offsets = new Uint32Array($source.length + 1);
  let position = 0;
  let bytes = 0;
  for (const character of $source) {
    offsets[position] = bytes;
    position += character.length;
    const code = character.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    offsets[position] = bytes;
  }
  return offsets;
}`,
      rust: String.raw`pub fn $name($source: &str) -> Vec<u32> {
    let mut offsets = vec![0; $source.encode_utf16().count() + 1];
    let mut position = 0;
    let mut bytes = 0u32;
    for character in $source.chars() {
        offsets[position] = bytes;
        position += character.len_utf16();
        bytes = bytes.wrapping_add(character.len_utf8() as u32);
        offsets[position] = bytes;
    }
    offsets
}`,
    },
  ],
  [
    'indexed-lines',
    {
      javascript: String.raw`export function $name($source) {
  const offsets = $offsets($source);
  let at = 0;
  return $source.split('\n').map((line) => {
    const text = line.replace(/\r$/u, '');
    const start = offsets[at];
    const end = offsets[at + text.length];
    const indent = offsets[at + /^\s*/u.exec(text)[0].length] - start;
    at += line.length + 1;
    return { start, end, indent };
  });
}`,
      rust: String.raw`pub fn $name($source: &str) -> Vec<(usize, usize, usize)> {
    let offsets = $offsets($source);
    let mut at = 0;
    $source.split('\n').map(|line| {
        let text = line.strip_suffix('\r').unwrap_or(line);
        let start = offsets[at] as usize;
        let end = offsets[at + text.encode_utf16().count()] as usize;
        let leading = text.chars().take_while(|&c| {
            c == '\u{feff}' || (c != '\u{85}' && c.is_whitespace())
        }).map(char::len_utf16).sum::<usize>();
        let indent = offsets[at + leading] as usize - start;
        at += line.encode_utf16().count() + 1;
        (start, end, indent)
    }).collect()
}`,
    },
  ],
  ['utf8-lines', namedLines(false)],
  ['ecmascript-utf8-lines', namedLines(true)],
  [
    'remap-indexed-intervals',
    {
      javascript: String.raw`export function $name($spans, $before, $after, $positions) {
  const result = [];
  for (const [row, original] of $positions.entries()) {
    const old = $before[row];
    const current = $after[original - 1];
    if (!old || !current) {
      continue;
    }
    const shift = current.start + current.indent - old.start - old.indent;
    for (const [start, end] of $spans) {
      const left = Math.max(start, old.start + old.indent);
      const right = Math.min(end, old.end);
      if (left < right) {
        result.push([
          Math.min(current.end, left + shift),
          Math.min(current.end, right + shift),
        ]);
      }
    }
  }
  return $merge(result);
}`,
      rust: String.raw`pub fn $name(
    $spans: &[(usize, usize)],
    $before: &[(usize, usize, usize)],
    $after: &[(usize, usize, usize)],
    $positions: &[Option<usize>],
) -> Vec<(usize, usize)> {
    let mut result = Vec::new();
    for (row, original) in $positions.iter().enumerate() {
        let Some(&(old, end_old, indent)) = $before.get(row) else { continue };
        let Some(&(current, end_new, padding)) = original.and_then(|n| n.checked_sub(1)).and_then(|n| $after.get(n)) else { continue };
        for &(start, end) in $spans {
            let left = start.max(old + indent);
            let right = end.min(end_old);
            if left < right {
                let shift = |at: usize| (at - old - indent + current + padding).min(end_new);
                result.push((shift(left), shift(right)));
            }
        }
    }
    $merge(result)
}`,
    },
  ],
  [
    'remap-named-intervals',
    {
      javascript: String.raw`/** @param {$pair[]} $spans @param {$record[]} $before @param {$record[]} $after */
export function $name($spans, $before, $after, $positions) {
  const result = [];
  for (const [row, original] of $positions.entries()) {
    const old = $before[row];
    const current = $after[original - 1];
    if (!old || !current) {
      continue;
    }
    for (const [start, end] of $spans) {
      const left = Math.max(start, old.start + old.indent);
      const right = Math.min(end, old.end);
      if (left < right) {
        const offset = at => Math.min(current.end, current.start + current.indent + at - old.start - old.indent);
        result.push([offset(left), offset(right)]);
      }
    }
  }
  return $merge(result);
}`,
      rust: String.raw`pub(crate) fn $name(
    $spans: &[$pair],
    $before: &[$record],
    $after: &[$record],
    $positions: &[Option<usize>],
) -> Vec<$pair> {
    let mut result = Vec::new();
    for (row, original) in $positions.iter().enumerate() {
        let Some(old) = $before.get(row) else { continue };
        let Some(current) = original
            .and_then(|row| row.checked_sub(1))
            .and_then(|row| $after.get(row))
        else {
            continue;
        };
        for &(start, end) in $spans {
            let left = start.max(old.start + old.indent);
            let right = end.min(old.end);
            if left < right {
                let offset = |at: usize| {
                    (current.start + current.indent + at - old.start - old.indent).min(current.end)
                };
                result.push((offset(left), offset(right)));
            }
        }
    }
    $merge(result)
}`,
    },
  ],
]);
