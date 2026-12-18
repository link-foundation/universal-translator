import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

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
  extendQueryForms(native);
  addSqliteCommands(native);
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

function extendQueryForms(native) {
  // VALUES can stand alone or seed a compound query in a recursive CTE.
  // The generic list also accepts (), which is not a query row.
  const select = native.rules.find(({ name }) => name === '_select_body');
  const values = native.rules.find(({ name }) => name === 'values');
  if (
    !select?.body.startsWith('(seq (ref select)') ||
    values?.body.split('(ref list)').length !== 3
  ) {
    throw new Error('The pinned SQL query alternatives changed');
  }
  const row = '(seq (not (seq (literal %28) (literal %29))) (ref list))';
  const query = values.body.replaceAll('(ref list)', row);
  // WHERE can filter the implicit single row of a SELECT without FROM.
  select.body = select.body.replace(
    '(optional (ref from))',
    '(optional (choice unordered (ref from) (ref where)))'
  );
  select.body = `(choice unordered ${select.body} (alias values ${query}))`;
  // Avoid exploring every expression at each column in long projections.
  // Commit only at a comma or clause boundary. Otherwise the full
  // grammar handles aliases, qualified names and compound expressions.
  // A comma cannot prefix a longer SQL token. Lex it once to avoid
  // testing every token rule for each separator.
  const projection = native.rules.find(
    ({ name }) => name === 'select_expression'
  );
  projection.body = projection.body.replace(
    '(literal %2C)',
    '(token (literal %2C))'
  );
  const term = native.rules.find(({ name }) => name === 'term');
  const boundary = (keyword) =>
    `(token (seq (ref keyword_${keyword}) (not ${identifierContinue})))`;
  const atom = '(choice ordered (ref literal) (ref field))';
  const binary = (operator) =>
    `(alias binary_expression (seq (capture labeled left ${atom}) (capture labeled operator (literal ${operator})) (capture labeled right (ref literal))))`;
  const simple = `(capture labeled value (choice ordered ${binary('%2B')} ${atom}))`;
  const end = `(and (choice ordered (token (literal %2C)) ${boundary('from')}))`;
  term.body = `(choice ordered (seq ${simple} ${end}) ${term.body})`;

  const relation = native.rules.find(({ name }) => name === 'relation');
  relation.body = `(choice ordered (seq (ref object_reference) (and ${boundary('where')})) ${relation.body})`;
  const where = native.rules.find(({ name }) => name === 'where');
  const filter = `(seq (ref keyword_where) (capture labeled predicate ${binary('%3D')}) (and ${boundary('union')}))`;
  where.body = `(choice ordered ${filter} ${where.body})`;
}

function addSqliteCommands(native) {
  // SQLite shell commands must begin in column zero and end on their line.
  // Keep the accepted commands separate from SQL statements and expressions.
  const program = native.rules.find(({ name }) => name === 'program');
  const space = '(repeat1 (class plain (char %20) (char %09)))';
  const quoted =
    '(seq (literal %22) (repeat0 (class negated (char %22) (char %0A) (char %0D))) (literal %22))';
  const commands = [
    `(seq (literal .output) ${space} (literal stderr))`,
    `(seq (literal .print) ${space} ${quoted})`,
    `(seq (literal .separator) ${space} ${quoted} ${space} ${quoted})`,
  ];
  native.rules.push({
    name: 'sqlite_command',
    kind: 'token',
    body: `(predicate (seq (choice ordered ${commands.join(' ')}) (choice ordered (seq (optional (literal %0D)) (literal %0A)) (not any))) (equal column (integer 0)))`,
  });
  program.body = `(seq (repeat0 (ref sqlite_command)) ${program.body})`;
}
