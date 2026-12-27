// Only one repeated atom is portable to the character-range matcher.
function characterRanges(chars) {
  if (!chars || chars.startsWith('^') || chars.includes('[')) {
    return null;
  }
  const ranges = [];
  for (let i = 0; i < chars.length; i++) {
    const lo = chars.charCodeAt(i);
    let hi = lo;
    if (chars[i + 1] === '-' && i + 2 < chars.length) {
      i += 2;
      hi = chars.charCodeAt(i);
      if (hi < lo) {
        return null;
      }
    }
    ranges.push([lo, hi]);
  }
  if (ranges.length <= 32) {
    return ranges;
  }
  // Bound the depth of the generated expression even for repeated ranges.
  const merged = [];
  for (const [lo, hi] of ranges.sort(([a], [b]) => a - b)) {
    const last = merged.at(-1);
    if (last && lo <= last[1] + 1) {
      last[1] = Math.max(last[1], hi);
    } else {
      merged.push([lo, hi]);
    }
  }
  return merged;
}

function repetitions(suffix) {
  switch (suffix) {
    case '':
      return [1, 1];
    case '+':
      return [1, null];
    case '*':
      return [0, null];
    case '?':
      return [0, 1];
    default: {
      const match = /^\{([0-9]+)(?:,([0-9]*))?\}$/u.exec(suffix);
      if (!match) {
        return null;
      }
      const min = Number(match[1]);
      const max = match[2] === '' ? null : Number(match[2] ?? match[1]);
      // PCRE limits repetition counts to 65535.
      if (min > 65535 || (max !== null && (min > max || max > 65535))) {
        return null;
      }
      return [min, max];
    }
  }
}

function parseAtom(core) {
  if (!core || core.includes('\\') || '.^$|?*+(){}]'.includes(core[0])) {
    return null;
  }
  const size = core.startsWith('[') ? core.indexOf(']') + 1 : 1;
  if (!size) {
    return null;
  }
  const chars = core.startsWith('[') ? core.slice(1, size - 1) : core[0];
  const ranges = characterRanges(chars);
  const bounds = repetitions(core.slice(size));
  if (!ranges || !bounds) {
    return null;
  }
  const [min, max] = bounds;
  return { ranges, min, max };
}

export function parseRegexPattern(raw) {
  const unsupported = new Error(`Unsupported regex literal ${raw}`);
  const sigil = raw.startsWith('~r/');
  const literal = sigil ? raw.slice(2) : raw;
  const match = /^\/([ -~]+)\/(u?)$/u.exec(literal);
  if (!match || match[1].includes('/') || match[1].includes('#{')) {
    throw unsupported;
  }
  const [, body, flags] = match;
  const left = sigil ? '\\A' : '^';
  const right = sigil ? '\\z' : '$';
  const start = body.startsWith(left);
  const end = body.endsWith(right);
  const core = body.slice(
    start ? left.length : 0,
    end ? -right.length : undefined
  );
  const atom = parseAtom(core);
  if (!atom) {
    throw unsupported;
  }
  return {
    javascript: `/${start ? '^' : ''}${core}${end ? '$' : ''}/${flags}`,
    elixir: `~r/${start ? '\\A' : ''}${core}${end ? '\\z' : ''}/${flags}`,
    ...atom,
    start,
    end,
  };
}
