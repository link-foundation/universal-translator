import { nestGrammarLinks } from '../js/src/grammar/links.js';
import { percentEncodeLinksText as encode } from '../vendor/meta-language-grammar/src/grammar-links.js';

const namePattern = /^[A-Za-z_][A-Za-z_0-9.]*$/u;
const lexeme =
  /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|::=|%%|\{:|:\}|%[A-Za-z][A-Za-z-]*|[A-Za-z_][A-Za-z_0-9.]*|[\s\S]/uy;

function lex(source) {
  const tokens = [];
  const next = new RegExp(lexeme);
  while (next.lastIndex < source.length) {
    const match = next.exec(source);
    const [text] = match;
    if (/^(?:\s|\/\/|\/\*)/u.test(text)) {
      continue;
    }
    if (text === '/' && source[match.index + 1] === '*') {
      throw new Error(`Unterminated comment at offset ${match.index}`);
    }
    if (text !== '{' && text !== '{:') {
      tokens.push({ text, offset: match.index });
      continue;
    }
    // Code delimiters in quoted strings and comments are already one lexeme.
    // Bison C and C++ actions balance braces, while CUP uses {: and :}.
    let depth = 1;
    while (depth) {
      const step = next.exec(source);
      if (!step) {
        throw new Error(`Unterminated action at offset ${match.index}`);
      }
      if (text === '{:' && step[0] === ':}') {
        break;
      }
      if (text === '{') {
        if (step[0] === '{') {
          depth += 1;
        }
        if (step[0] === '}') {
          depth -= 1;
        }
      }
    }
    tokens.push({ text, offset: match.index, actionEnd: next.lastIndex });
  }
  return tokens;
}

function readBison(tokens) {
  const boundary = tokens.findIndex(({ text }) => text === '%%');
  if (boundary < 0) {
    throw new Error('Bison grammar has no productions section');
  }
  const end = tokens.findIndex(
    ({ text }, index) => index > boundary && text === '%%'
  );
  const header = tokens.slice(0, boundary);
  const start = header.findIndex(({ text }) => text === '%start');
  return {
    start: start < 0 ? undefined : header[start + 1]?.text,
    ...bisonTerminals(header),
    productions: tokens.slice(boundary + 1, end < 0 ? undefined : end),
  };
}

function bisonTerminals(header) {
  const terminals = new Set();
  const aliases = new Map();
  const tokenDirectives = new Set([
    '%token',
    '%left',
    '%right',
    '%nonassoc',
    '%precedence',
  ]);
  for (const [index, token] of header.entries()) {
    if (!tokenDirectives.has(token.text)) {
      continue;
    }
    let name;
    for (let cursor = index + 1; cursor < header.length; cursor++) {
      const { text } = header[cursor];
      if (text.startsWith('%') || text === ';') {
        break;
      }
      if (text === '<') {
        while (header[cursor] && header[cursor].text !== '>') {
          cursor++;
        }
        name = undefined;
      } else if (namePattern.test(text)) {
        name = text;
        terminals.add(name);
      } else if (token.text === '%token' && name && text.startsWith('"')) {
        aliases.set(text, name);
        name = undefined;
      }
    }
  }
  return { terminals, aliases };
}

function readCup(tokens) {
  const boundary = tokens.findIndex(({ text }) => text === '::=') - 1;
  if (boundary < 0) {
    throw new Error('CUP grammar has no productions');
  }
  const header = tokens.slice(0, boundary);
  const start = header.findIndex(
    ({ text }, index) => text === 'start' && header[index + 1]?.text === 'with'
  );
  const terminals = new Set();
  for (const [index, token] of header.entries()) {
    if (token.text !== 'terminal' || header[index - 1]?.text === 'non') {
      continue;
    }
    // Taking the last word of the first declaration skips the optional type.
    let previous;
    for (const { text } of header.slice(index + 1)) {
      if (text === ',' || text === ';') {
        if (previous !== undefined) {
          terminals.add(previous);
        }
        if (text === ';') {
          break;
        }
      }
      previous = text;
    }
  }
  return {
    start: start < 0 ? undefined : header[start + 2]?.text,
    terminals,
    aliases: new Map(),
    productions: tokens.slice(boundary),
  };
}

const literalEscapes = new Map([
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
  ['\\', '\\'],
  ['"', '"'],
  ["'", "'"],
]);

function atom(text, used) {
  if (text.startsWith('"') || text.startsWith("'")) {
    if (text.length < 2) {
      throw new Error('Unterminated grammar literal');
    }
    const literal = text.slice(1, -1).replace(/\\(.)/gsu, (_, escaped) => {
      const value = literalEscapes.get(escaped);
      if (value === undefined) {
        throw new Error(`Unsupported literal escape \\${escaped}`);
      }
      return value;
    });
    return `(literal ${encode(literal)})`;
  }
  if (!namePattern.test(text)) {
    throw new Error(`Unexpected grammar symbol ${text}`);
  }
  used.add(text);
  return `(ref ${encode(text)})`;
}

const sequence = (parts) => {
  if (!parts.length) {
    return 'empty';
  }
  return parts.length === 1 ? parts[0] : `(seq ${parts.join(' ')})`;
};

function productionAtom(token, stream, spec) {
  const body = atom(
    spec.aliases.get(token.text) ?? token.text,
    spec.referenced
  );
  if (spec.bison || stream.peek()?.text !== ':') {
    return body;
  }
  stream.read();
  const label = stream.read()?.text;
  if (!label || !namePattern.test(label)) {
    throw new Error(`Missing CUP symbol binding at offset ${token.offset}`);
  }
  return `(capture labeled ${encode(label)} ${body})`;
}

function readAlternatives(stream, spec, name, alternatives, diagnostics) {
  let parts = [];
  for (let token = stream.read(); token; token = stream.read()) {
    const { text, offset, actionEnd } = token;
    if (text === ';' || text === '|') {
      alternatives.push(sequence(parts));
      if (text === ';') {
        return;
      }
      parts = [];
    } else if (actionEnd !== undefined) {
      diagnostics.actions.push({
        rule: name,
        alternative: alternatives.length,
        offset,
        end: actionEnd,
      });
    } else if (text === '%prec') {
      const precedence = stream.read()?.text;
      if (!precedence || precedence === ';' || precedence === '|') {
        throw new Error(`Missing precedence symbol for ${name}`);
      }
      diagnostics.precedences.push({
        rule: name,
        alternative: alternatives.length,
        precedence,
        offset,
      });
    } else if (!spec.bison || text !== '%empty') {
      parts.push(productionAtom(token, stream, spec));
    }
  }
  throw new Error(`Missing production terminator for ${name}`);
}

function readProductions(spec) {
  const productions = new Map();
  const referenced = new Set();
  const diagnostics = { actions: [], precedences: [] };
  const context = { bison: spec.bison, aliases: spec.aliases, referenced };
  const { productions: rules } = spec;
  let cursor = 0;
  const stream = { read: () => rules[cursor++], peek: () => rules[cursor] };
  while (cursor < rules.length) {
    const { text: name } = stream.read();
    if (
      !namePattern.test(name) ||
      stream.read()?.text !== (spec.bison ? ':' : '::=')
    ) {
      throw new Error(`Expected production for ${name}`);
    }
    const alternatives = productions.get(name) ?? [];
    productions.set(name, alternatives);
    readAlternatives(stream, context, name, alternatives, diagnostics);
  }
  return { productions, referenced, diagnostics };
}

/** Preserve the production layer without executing scanner or parser code. */
export function importParserGenerator(source, format) {
  const bison = format === 'bison';
  if (!bison && format !== 'java-cup') {
    throw new Error(`Unsupported grammar generator ${format}`);
  }
  const tokens = lex(source);
  const spec = bison ? readBison(tokens) : readCup(tokens);
  const { productions, referenced, diagnostics } = readProductions({
    ...spec,
    bison,
  });
  const { actions, precedences } = diagnostics;
  const start = spec.start ?? productions.keys().next().value;
  if (!productions.has(start)) {
    throw new Error(`Unknown start production ${start}`);
  }
  // The parser-generator recovery symbol is predefined by both tools.
  if (referenced.has('error')) {
    spec.terminals.add('error');
  }
  for (const terminal of spec.terminals) {
    if (productions.has(terminal)) {
      throw new Error(`Terminal ${terminal} also declared as a production`);
    }
  }
  const scanner = spec.terminals.size
    ? `(scanner ${format} (tokens ${[...spec.terminals].map(encode).join(' ')}) (operations))\n`
    : '';
  const lines = [...productions].map(([name, alternatives]) => {
    const body =
      alternatives.length === 1
        ? alternatives[0]
        : `(choice unordered ${alternatives.join(' ')})`;
    return `(rule ${encode(name)} normal ${body} (source-names (${format} ${encode(name)})))\n`;
  });
  return {
    links: nestGrammarLinks(
      `(grammar (start ${encode(start)}) (matching generalized))\n${scanner}${lines.join('')}`
    ),
    diagnostics,
    lowering: {
      approximations: [],
      unsupported: [
        'Parser-generator conflict resolution and scanner semantics require a native port.',
        ...(actions.length
          ? [
              `${actions.length} production actions preserved in the source artifact.`,
            ]
          : []),
        ...(precedences.length
          ? [
              `${precedences.length} production precedence overrides require native lowering.`,
            ]
          : []),
      ],
    },
  };
}
