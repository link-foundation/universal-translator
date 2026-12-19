// SQLite CLI fileio extension. Materialize each read, and consume writefile's
// byte count without printing it. NOT NULL propagates failed reads/writes.
import { fileOperations } from '../meta/sqlite-files.js';
import { name, node, number, text } from '../meta/tree.js';
import { SyntaxError } from './lexer.js';

const table = (key) => `v_${key}`;
const scalar = (value) =>
  value.kind === 'Name'
    ? `(SELECT value FROM ${table(value.name)})`
    : `'${value.value.replaceAll("'", "''")}'`;
const bytes = (value) =>
  value.kind === 'ReadFileBytes'
    ? `readfile(${scalar(value.arguments[0])})`
    : scalar(value);

export function writeSqliteFiles(statements, fragment, line) {
  const lines = ['CREATE TEMP TABLE ut_io(status INTEGER NOT NULL);'];
  for (const {
    kind,
    name: key,
    type,
    value,
    expression,
    newline,
  } of statements) {
    if (kind === 'Declaration') {
      lines.push(
        `CREATE TEMP TABLE ${table(key)}(value ${type === 'array' ? 'BLOB' : 'TEXT'} NOT NULL);`,
        `INSERT INTO ${table(key)} VALUES(${bytes(value)});`
      );
    } else if (kind === 'Assignment') {
      lines.push(`UPDATE ${table(key)} SET value = ${bytes(value)};`);
    } else if (kind === 'Print') {
      const query = `SELECT ${value.value};`;
      lines.push(newline ? query : `${fragment}\n${query}\n${line}`);
    } else {
      const [path, data] = expression.arguments;
      lines.push(
        `INSERT INTO ut_io VALUES(writefile(${scalar(path)}, ${bytes(data)}));`
      );
    }
  }
  return lines.join('\n');
}

function consume(parser, tokens) {
  for (const word of tokens.split(' ')) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    parser.expect(word);
  }
}

function binding(parser) {
  const key = parser.expectName().toLowerCase();
  if (!key.startsWith('v_')) {
    throw new SyntaxError('Expected SQLite file binding', parser.peek().line);
  }
  return key.slice(2);
}

function readScalar(parser) {
  if (parser.peek().type === 'text') {
    return text(parser.next().value);
  }
  consume(parser, '( SELECT value FROM');
  const value = name(binding(parser));
  parser.expect(')');
  return value;
}

function readValue(parser) {
  if (!parser.accept('readfile')) {
    return readScalar(parser);
  }
  parser.expect('(');
  const path = readScalar(parser);
  parser.expect(')');
  return node('ReadFileBytes', { arguments: [path] });
}

function statement(parser, fragment, line) {
  if (parser.accept('create')) {
    consume(parser, 'TEMP TABLE');
    const key = binding(parser);
    consume(parser, '( value');
    const type = parser.accept('blob') ? 'array' : 'text';
    if (type === 'text') {
      parser.expect('text');
    }
    consume(parser, `NOT NULL ) ; INSERT INTO ${table(key)} VALUES (`);
    const value = readValue(parser);
    consume(parser, ') ;');
    return node('Declaration', { name: key, type, value, mutable: true });
  }
  if (parser.accept('update')) {
    const key = binding(parser);
    consume(parser, 'SET value =');
    const value = readValue(parser);
    parser.expect(';');
    return node('Assignment', { name: key, operator: '=', value });
  }
  if (parser.accept('insert')) {
    consume(parser, 'INTO ut_io VALUES ( writefile (');
    const path = readScalar(parser);
    parser.expect(',');
    const data = readValue(parser);
    consume(parser, ') ) ;');
    return node('Evaluate', {
      expression: node('WriteFileBytes', { arguments: [path, data] }),
    });
  }
  const newline = parser.peek().type !== 'directive';
  if (!newline && parser.next().value !== fragment) {
    throw new SyntaxError(
      'Expected SQLite fragment separator',
      parser.peek().line
    );
  }
  consume(parser, 'SELECT');
  const token = parser.next();
  if (token.type !== 'number' || !/^[0-9]+$/u.test(token.value)) {
    throw new SyntaxError('Expected SQLite integer output', token.line);
  }
  parser.expect(';');
  if (!newline) {
    if (
      parser.next().type !== 'newline' ||
      parser.peek().type !== 'directive' ||
      parser.next().value !== line
    ) {
      throw new SyntaxError('Expected SQLite line separator', token.line);
    }
  }
  return node('Print', { value: number(Number(token.value)), newline });
}

export function readSqliteFiles(parser, fragment, line) {
  consume(parser, 'CREATE TEMP TABLE ut_io ( status INTEGER NOT NULL ) ;');
  const statements = [];
  parser.skipSeparators();
  while (parser.peek().type !== 'end') {
    statements.push(statement(parser, fragment, line));
    parser.skipSeparators();
  }
  if (!fileOperations(statements)) {
    throw new SyntaxError('Invalid SQLite file operations', 1);
  }
  parser.fileItems = statements.length;
  return node('Statements', { statements });
}
