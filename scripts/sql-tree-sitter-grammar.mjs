import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const startTag = '_dollar_quoted_string_start_tag';
const endTag = '_dollar_quoted_string_end_tag';
const dollarString = '_dollar_quoted_string';
const stringStart = '_ut_dollar_string_start';
const stringEnd = '_ut_dollar_string_end';
const ordinaryDollar = '_ut_ordinary_dollar';
const bodyBoundary = '_ut_dollar_body_boundary';
const tagStart =
  '(range A Z) (range a z) (char _) (range %C2%80 %ED%9F%BF) (range %EE%80%80 %F4%8F%BF%BF)';
const tag = `(seq (literal %24) (optional (seq (class plain ${tagStart}) (repeat0 (class plain (range 0 9) ${tagStart})))) (literal %24))`;
const identifierStart =
  '(class plain (range A Z) (range a z) (char _) (range %C3%80 %C5%BF))';
const identifierContinue =
  '(class plain (range 0 9) (range A Z) (range a z) (char _) (char %24) (range %C3%80 %C5%BF))';
const matches = (name) =>
  `(predicate ${tag} (equal matched (variable ${name})))`;
const outerEnd = matches('sql_body_tag');
const openAlias = `(alias dollar_quote (ref ${startTag}))`;
const closeAlias = `(alias dollar_quote (ref ${endTag}))`;
const boundaryToken = `(alias unnamed_token (immediateToken (ref ${bodyBoundary})))`;
const blockStatement = '(seq (ref _function_body_statement) (literal %3B))';
const proceduralStatement =
  '(seq (choice unordered (ref _function_body_statement) (ref keyword_return)) (literal %3B))';
const functionResult =
  '(ref keyword_returns) (choice unordered (ref _type) (seq (ref keyword_setof) (ref _type)) (seq (ref keyword_table) (ref column_definitions)) (ref keyword_trigger))';
const boundaryOperations = [
  'mark',
  '(set sql_body_length (length (variable sql_body_tag)))',
  `(while (not (next ${outerEnd})) (do advance (set sql_body_length (add (variable sql_body_length) (integer 1)))))`,
  `(emit ${bodyBoundary})`,
].join(' ');

function boundDollarBodies(rule) {
  const [before, ...bodies] = rule.body.split(openAlias);
  if (
    bodies.length !== 2 ||
    !bodies[0].includes(blockStatement) ||
    bodies.some((body) => !body.includes(closeAlias))
  ) {
    throw new Error(`The pinned SQL ${rule.name} dollar alternatives changed`);
  }
  return (
    before +
    bodies
      .map((body, index) => {
        const end = body.indexOf(closeAlias) + closeAlias.length;
        const suffix = body.slice(0, end).trimStart();
        // A PL/pgSQL block can exit with RETURN; SQL-standard bodies still
        // require an expression. Only the first dollar alternative is a block.
        const content =
          index === 0
            ? suffix.replace(blockStatement, proceduralStatement)
            : suffix;
        const bounded = `(predicate (seq ${boundaryToken} ${content}) (equal (length matched) (variable sql_body_length)))`;
        return `${openAlias} ${bounded}${body.slice(end)}`;
      })
      .join('')
  );
}

export function importSqlTreeSitterGrammar(source) {
  // Scan ahead from the opener to remember the first matching closer.
  // The procedural subgrammar cannot consume past that boundary,
  // even when an inner SQL quote or comment would swallow the closing tag.
  const native = importTreeSitterNative(source, {
    scanners: `(scanner sql_body_boundary (tokens ${bodyBoundary}) (operations ${boundaryOperations}))`,
    externals: {
      [startTag]: `(token ${tag})`,
      [endTag]: `(token ${outerEnd})`,
      [dollarString]: `(token (seq (ref ${stringStart}) (repeat0 (seq (not (ref ${stringEnd})) (not ${outerEnd}) any)) (ref ${stringEnd})))`,
    },
  });
  const identifier = native.rules.find(({ name }) => name === '_identifier');
  const createFunction = native.rules.find(
    ({ name }) => name === 'create_function'
  );
  if (!createFunction?.body.includes(functionResult)) {
    throw new Error('The pinned SQL CREATE FUNCTION result clause changed');
  }
  // PostgreSQL derives a result type from OUT or INOUT parameters during DDL
  // validation. The grammar accepts an omitted result clause at parse time.
  createFunction.body = createFunction.body.replace(
    functionResult,
    `(optional (seq ${functionResult}))`
  );
  const bodyRules = native.rules.filter(
    ({ name }) => name === 'function_body' || name === 'procedure_body'
  );
  if (
    identifier?.body !==
      `(seq ${identifierStart} (repeat0 ${identifierContinue}))` ||
    bodyRules.length !== 2 ||
    native.rules.some(({ name }) =>
      [stringStart, stringEnd, ordinaryDollar, bodyBoundary].includes(name)
    ) ||
    ![startTag, endTag, dollarString].every((name) =>
      native.rules.some((rule) => rule.name === name && rule.external)
    )
  ) {
    throw new Error('The pinned SQL dollar quoting rules changed');
  }

  // Inside a procedural body, its closing tag is a token boundary even when
  // an identifier or keyword directly precedes it. Outside the body, the tag
  // variable is unset and dollar signs remain legal inside identifiers.
  identifier.body = `(seq ${identifierStart} (repeat0 (seq (not ${outerEnd}) ${identifierContinue})))`;
  bodyRules.forEach((rule) => {
    rule.body = boundDollarBodies(rule);
  });
  for (const rule of native.rules) {
    if (rule.kind === 'token' && rule.name.startsWith('keyword_')) {
      rule.body = `(seq ${rule.body} (not (ref ${ordinaryDollar})))`;
    }
  }
  native.rules.push(
    {
      name: stringStart,
      kind: 'silent',
      body: `(seq (not ${outerEnd}) ${tag})`,
    },
    { name: stringEnd, kind: 'silent', body: matches('sql_string_tag') },
    {
      name: ordinaryDollar,
      kind: 'silent',
      body: `(seq (not ${outerEnd}) (literal %24))`,
    }
  );
  const actions = {
    [startTag]: '(action (set sql_body_tag matched))',
    [endTag]: '(action (set sql_body_tag (integer 0)))',
    [stringStart]: '(action (set sql_string_tag matched))',
    [dollarString]: '(action (set sql_string_tag (integer 0)))',
    function_body: '(action (set sql_body_length (integer 0)))',
    procedure_body: '(action (set sql_body_length (integer 0)))',
  };
  return {
    links: renderTreeSitterNative(native, {
      annotate: ({ name }) =>
        Object.hasOwn(actions, name) ? [actions[name]] : [],
    }),
    report: native.report,
  };
}
