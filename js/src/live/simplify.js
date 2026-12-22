// Lexical simplification for the query tab. Never feed query text to an
// execution engine. Keep incomplete literals intact during manual editing.
function quotedEnd(text, start, delimiter, escapes) {
  for (let i = start + delimiter.length; i < text.length; i++) {
    if (text.startsWith(delimiter, i)) {
      return i + delimiter.length;
    }
    if (escapes && text[i] === '\\') {
      i++;
    }
  }
  return text.length;
}

function blockEnd(text, start) {
  let depth = 1;
  for (let i = start + 2; i < text.length; i++) {
    if (text.startsWith('/*', i)) {
      depth++;
      i++;
    } else if (text.startsWith('*/', i)) {
      if (--depth === 0) {
        return i + 2;
      }
      i++;
    }
  }
  return text.length;
}

function literalEnd(text, i, sql, dollar) {
  const c = text[i];
  if (sql && text.startsWith('/*', i)) {
    return blockEnd(text, i);
  }
  if (sql && c === '$') {
    const tag = dollar.exec(text)?.[0];
    if (tag) {
      const close = text.indexOf(tag, i + tag.length);
      return close < 0 ? text.length : close + tag.length;
    }
  }
  if (c === '"' || (sql && c === "'")) {
    const delimiter = !sql && text.startsWith('"""', i) ? '"""' : c;
    return quotedEnd(
      text,
      i,
      delimiter,
      !sql || /[eE]/.test(text[i - 1] ?? '')
    );
  }
  return i;
}

function readSpace(text, i, sql, tokens) {
  let end = i + 1;
  while (end < text.length && /\s/.test(text[end])) {
    end++;
  }
  // PostgreSQL concatenates adjacent string literals across a newline.
  const newline =
    sql &&
    text[i - 1] === "'" &&
    text[end] === "'" &&
    /[\r\n]/.test(text.slice(i, end));
  tokens.push(newline ? '\n' : ' ');

  return end;
}

function tokenize(text, sql) {
  const tokens = [];
  const word = /[\p{L}\p{N}_]+/uy;
  const dollar = /\$(?:[a-z_]\w*)?\$/iy;
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    word.lastIndex = dollar.lastIndex = i;
    let end = literalEnd(text, i, sql, dollar);
    if (end === i) {
      if (text.startsWith(sql ? '--' : '#', i)) {
        while (end < text.length && !/[\r\n]/.test(text[end])) {
          end++;
        }
        if (!sql) {
          i = end;
          continue;
        }
        if (end < text.length) {
          end++;
        }
      } else if (/\s/.test(c) || (!sql && c === ',')) {
        i = readSpace(text, i, sql, tokens);
        continue;
      } else {
        end = word.exec(text) ? word.lastIndex : i + 1;
      }
    }
    tokens.push(text.slice(i, end));
    i = end;
  }
  return tokens;
}

const predicateEnd =
  /^(?:\)|;|limit|group|order|offset|returning|having|union)$/i;

function simplifySql(tokens) {
  // BETWEEN ... AND TRUE uses AND as a delimiter. Avoid folding in
  // statements containing it, or in identifiers containing dollar signs.
  if (tokens.some((t) => /^between$/i.test(t) || t === '$')) {
    return tokens;
  }
  const result = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === ' ' && /^(?:and|or)$/i.test(tokens[i + 1])) {
      const value = /^and$/i.test(tokens[i + 1]) ? 'true' : 'false';
      let j = i + 2;
      if (tokens[j] === ' ') {
        j++;
      }
      const literal = tokens[j]?.toLowerCase();
      if (literal === value || literal === `'${value}'`) {
        const after = j + (tokens[j + 1] === ' ' ? 2 : 1);
        if (after === tokens.length || predicateEnd.test(tokens[after])) {
          i = j;
          continue;
        }
      }
    }
    result.push(token);
  }
  return result;
}

export function simplify(text, language) {
  if (language === 'sql') {
    const tokens = simplifySql(tokenize(text, true));
    if (tokens.at(-1) === ' ') {
      tokens.pop();
    }
    return tokens.slice(tokens[0] === ' ' ? 1 : 0).join('');
  }
  if (language !== 'graphql') {
    return text;
  }
  const result = [];
  let space = false;
  for (const token of tokenize(text, false)) {
    if (token === ' ') {
      space = true;
      continue;
    }
    if (
      space &&
      result.length &&
      !/^[({[:$@!]$/.test(result.at(-1)) &&
      !/^[)}\]:!(]$/.test(token)
    ) {
      result.push(' ');
    }
    result.push(token);
    space = false;
  }
  return result.join('');
}
