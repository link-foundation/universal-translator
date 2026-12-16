// Check the tokens the meta-language ANTLR importer would otherwise skip.
// Treat strings and character classes as opaque, including literal '->' and
// braces. Each unimplemented feature keeps the catalog entry incomplete.
import { readFile } from 'node:fs/promises';
import { tokenizeAntlr } from '../vendor/meta-language-grammar/src/grammar-importers/antlr-lexer.js';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';

function skipsTrivia(rule, commands) {
  return (
    rule.kind === 'token' &&
    rule.channel === 'skip' &&
    commands.length === 1 &&
    commands[0].kind === 'ident' &&
    commands[0].value === 'skip'
  );
}

function checkRule(name, body, grammar, corrected, reject) {
  const rule = grammar.rule(name);
  if (!rule) {
    reject('missing production');
    return;
  }
  for (const [i, token] of body.entries()) {
    const next = body[i + 1];
    if (token.kind === 'action') {
      reject(next?.kind === 'question' ? 'semantic predicate' : 'action');
    }
    if (token.kind === 'arrow') {
      if (!skipsTrivia(rule, body.slice(i + 1))) {
        reject('unsupported lexer command');
      }
    }
    if (
      ['plus', 'star', 'question'].includes(token.kind) &&
      next?.kind === 'question' &&
      !corrected.has(name)
    ) {
      reject('non-greedy quantifier');
    }
    if (['langle', 'hash'].includes(token.kind)) {
      reject('alternative label or option');
    }
  }
}

function inspectStatement(name, statement, grammar, state) {
  const { unsupported, productions, corrected } = state;
  const fragment = statement[0]?.value === 'fragment';
  const ruleName = statement[fragment ? 1 : 0]?.value;
  if (statement[fragment ? 2 : 1]?.kind !== 'colon') {
    unsupported.add(
      `${name}: unsupported directive or rule prelude ${ruleName}`
    );
    return;
  }
  if (productions.has(ruleName)) {
    unsupported.add(`duplicate rule ${ruleName}`);
  }
  productions.add(ruleName);
  checkRule(
    ruleName,
    statement.slice(fragment ? 3 : 2),
    grammar,
    corrected,
    (why) => unsupported.add(`${ruleName}: ${why}`)
  );
}

function inspectPart(source, grammar, state) {
  const tokens = tokenizeAntlr(source).filter(({ kind }) => kind !== 'comment');
  const { unsupported, lexerNames, vocabularies } = state;
  let i = 0;
  const keyword = (word) =>
    tokens[i]?.kind === 'ident' && tokens[i].value === word;
  const take = (kind) => {
    if (tokens[i]?.kind !== kind) {
      throw new Error(`Expected ANTLR ${kind} at token ${i}`);
    }
    return tokens[i++];
  };
  const lexer = keyword('lexer');
  const parser = keyword('parser');
  if (lexer || parser) {
    i++;
  }
  if (!keyword('grammar')) {
    unsupported.add('expected one ANTLR grammar header per part');
    return;
  }
  i++;
  const name = take('ident').value;
  take('semicolon');
  if (lexer) {
    lexerNames.push(name);
  }
  const firstVocabulary = vocabularies.length;
  const directiveBlock = () => {
    const directive = take('ident').value;
    const block = take('action').value;
    const match = /^\s*tokenVocab\s*=\s*([A-Za-z_]\w*)\s*;\s*$/u.exec(block);
    if (directive === 'options' && match && parser) {
      vocabularies.push(match[1]);
    } else {
      unsupported.add(`${name}: unsupported ${directive} block`);
    }
  };
  while (i < tokens.length) {
    if (['options', 'tokens', 'channels'].some(keyword)) {
      directiveBlock();
      continue;
    }
    const start = i;
    while (i < tokens.length && tokens[i].kind !== 'semicolon') {
      i++;
    }
    const statement = tokens.slice(start, i);
    take('semicolon');
    inspectStatement(name, statement, grammar, state);
  }
  if (parser && vocabularies.length === firstVocabulary) {
    unsupported.add(`${name}: missing tokenVocab declaration`);
  }
}

export function inspectAntlr(parts, grammar, corrected = new Set()) {
  const state = {
    unsupported: new Set(),
    productions: new Set(),
    lexerNames: [],
    vocabularies: [],
    corrected,
  };
  for (const part of parts) {
    inspectPart(part, grammar, state);
  }
  const { lexerNames, vocabularies, unsupported } = state;
  if (lexerNames.length > 1 || vocabularies.length > 1) {
    unsupported.add('multiple ANTLR vocabularies');
  }
  for (const name of vocabularies) {
    if (!lexerNames.includes(name)) {
      unsupported.add(`unresolved tokenVocab ${name}`);
    }
  }
  for (const name of grammar.externalTokens()) {
    unsupported.add(`external token ${name}`);
  }
  return {
    diagnostics: {
      lexerNames,
      vocabularies,
      productions: state.productions.size,
    },
    report: { approximations: [], unsupported: [...unsupported] },
  };
}

export async function importAntlrParts(entry, parts) {
  const workspace = createGrammarWorkspace({
    afterImport(grammar, { format }) {
      if (format === 'antlr') {
        grammar.declarations = { ...grammar.declarations, matching: 'longest' };
      }
      return grammar;
    },
  });
  const { grammar } = workspace.import({ ...entry, source: parts.join('\n') });
  const corrected = new Set();
  let executable = grammar;
  if (entry.id === 'wat') {
    const comment = grammar.rule('COMMENT');
    if (
      comment?.kind !== 'token' ||
      comment.channel !== 'skip' ||
      grammar.rule('BLOCK_COMMENT') ||
      grammar.rule('WAT_COMMENT')
    ) {
      throw new Error('The pinned WAT comment rule changed');
    }
    const read = (file) =>
      readFile(
        new URL(`../data/grammars/wat/${file}.lino`, import.meta.url),
        'utf8'
      );
    for (const overlay of ['comments', 'strings']) {
      workspace.import({
        id: `wat-${overlay}`,
        language: entry.language,
        edition: entry.edition,
        format: 'links',
        source: await read(overlay),
      });
    }
    executable = workspace.compose(await read('substitutions'), entry);
    // Merge canonicalizes equal rules (FXX and MFXX). Keep annotations
    // from every source identity on the corresponding executable rule.
    for (const [name, rule] of executable.rules) {
      const docs = rule.sourceNames
        .filter((alias) => alias.source === entry.id)
        .map((alias) => grammar.rule(alias.name)?.doc)
        .filter(Boolean);
      if (docs.length) {
        executable.rules.set(
          name,
          Object.freeze({ ...rule, doc: docs.join('\n') })
        );
      }
    }
    corrected.add('COMMENT');
  }
  const { diagnostics, report } = inspectAntlr(parts, grammar, corrected);
  if (corrected.size) {
    diagnostics.syntaxCorrections = [
      {
        rule: 'COMMENT',
        issue: 'https://github.com/antlr/grammars-v4/issues/5279',
      },
      {
        rule: 'String_',
        issue: 'https://github.com/antlr/grammars-v4/issues/5292',
      },
    ];
  }
  return {
    diagnostics,
    report,
    links: grammarEngine.renderGrammarLinks(executable),
  };
}
