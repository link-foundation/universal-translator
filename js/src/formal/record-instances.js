import { node } from '../meta/tree.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
import { languageSyntax } from './languages.js';
import { tokenize } from './lexer.js';
import { dynamicRecords } from './record-model.js';
import { neutralName } from './names.js';

export function recordLiteralType(value) {
  if (value?.kind === 'Text' && typeof value.value === 'string') {
    return 'text';
  }
  if (value?.kind === 'Boolean' && typeof value.value === 'boolean') {
    return 'boolean';
  }
  if (value?.kind !== 'Number') {
    return undefined;
  }
  if (value.type === 'real') {
    return Number.isFinite(value.value) ? 'real' : undefined;
  }
  const number = value.value;
  return Number.isInteger(number) &&
    number >= -2147483648 &&
    number <= 2147483647 &&
    !Object.is(number, -0)
    ? 'integer'
    : undefined;
}

function constructorNames(definitions, language) {
  return new Map(
    definitions.map((definition) => [
      language === 'python'
        ? definition.name
        : language === 'rust'
          ? `${definition.name}::new`
          : `new ${definition.name}`,
      definition,
    ])
  );
}

function checkSource(statements, language) {
  const rust = language === 'rust';
  const origin = statements.map(sourceOrigin).find(Boolean);
  if (!origin) {
    return () => false;
  }
  const bytes = new globalThis.TextEncoder().encode(origin.source);
  const mayFormat = !rust && /%|\\[xu]/u.test(origin.source);
  const decoder = new globalThis.TextDecoder();
  const syntax = languageSyntax(language);
  return (statement) => {
    if (['Comment', 'Blank'].includes(statement.kind)) {
      return true;
    }
    const spans = sourceOrigin(statement)?.spans;
    if (!spans?.length) {
      return false;
    }
    const written = decoder.decode(
      bytes.subarray(spans[0][0], spans.at(-1)[1])
    );
    const tokens = tokenize(written, syntax);
    if (
      tokens.some(
        ({ type, value }) =>
          type === 'text' &&
          /\\(?:x|u(?!\{))/u.test(value.replace(/\\\\/gu, ''))
      ) ||
      (rust && !preservesRustCasts(tokens))
    ) {
      return false;
    }
    if (statement.kind !== 'Print' || statement.fromLibrary) {
      return true;
    }
    return supportsPrint(tokens, language, mayFormat);
  };
}

function supportsPrint(tokens, language, mayFormat) {
  if (language === 'csharp') {
    return (
      ['System.Console.WriteLine(', 'System.Console.Write('].includes(
        tokens
          .slice(0, 6)
          .map((token) => token.value)
          .join('')
      ) && !hasMultipleArguments(tokens.slice(6))
    );
  }
  if (dynamicRecords.includes(language)) {
    return (
      tokens[0]?.value === (language === 'dart' ? 'print' : 'println') &&
      tokens[1]?.value === '(' &&
      !hasMultipleArguments(tokens.slice(2))
    );
  }
  if (language === 'python') {
    return tokens[0]?.value === 'print';
  }
  if (language !== 'rust') {
    return (
      tokens
        .slice(0, 4)
        .map(({ value }) => value)
        .join('') === 'console.log(' &&
      (!mayFormat || !hasMultipleArguments(tokens.slice(4)))
    );
  }
  return supportsRustPrint(tokens);
}

function supportsRustPrint(tokens) {
  const [macro, open, format] = tokens;
  return (
    ['print!', 'println!'].includes(macro?.value) &&
    open?.value === '(' &&
    format?.type === 'text' &&
    !/[{}]/u.test(format.value.replace(/\{\}|\{\{|\}\}/gu, ''))
  );
}

// Node uses its first string as a format only when another argument follows.
function hasMultipleArguments(tokens) {
  let depth = 0;
  for (const { type, value } of tokens) {
    if (type !== 'symbol') {
      continue;
    }
    if (value === ',' && depth === 0) {
      return true;
    }
    if (['(', '[', '{'].includes(value)) {
      depth += 1;
    } else if ([')', ']', '}'].includes(value)) {
      depth -= 1;
    }
  }
  return false;
}

function preservesRustCasts(tokens) {
  return tokens.every(
    (token, index) =>
      token.type !== 'name' ||
      token.value !== 'as' ||
      (tokens[index - 1]?.type === 'number' &&
        tokens[index + 1]?.value === 'i64')
  );
}

// TypeScript number covers integer and real literals. Rust f64 does not.
function matchesField(type, actual, rust) {
  return (
    type === undefined ||
    type === actual ||
    (!rust && type === 'real' && actual === 'integer')
  );
}

// Track scalar fields and their assignments within the same linear scope.
class RecordScope {
  constructor(definitions, language) {
    this.constructors = constructorNames(definitions, language);
    this.names = new Set(['console']);
    this.types = new Set(definitions.map(({ name }) => name));
    this.records = new Map();
    this.scalars = new Map();
    this.observed = new Map();
    this.rust = language === 'rust';
    this.language = language;
  }

  scalarType(value) {
    return (
      recordLiteralType(value) ??
      value?.type ??
      (value?.kind === 'Name' ? this.scalars.get(value.name) : undefined)
    );
  }

  scalar(value) {
    if (recordLiteralType(value)) {
      return value;
    }
    if (value.kind === 'Interpolation') {
      const parts = value.parts.map((part) => this.scalar(part));
      return parts.every(Boolean)
        ? inheritOrigin({ ...value, parts }, value)
        : undefined;
    }
    if (
      value.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(value.operator)
    ) {
      const left = this.scalar(value.left);
      const right = this.scalar(value.right);
      const type = this.scalarType(left);
      if (
        ['integer', 'real'].includes(type) &&
        type === this.scalarType(right)
      ) {
        return inheritOrigin({ ...value, left, right, type }, value);
      }
      return undefined;
    }
    if (value.kind !== 'Name') {
      return undefined;
    }
    if (this.scalars.has(value.name)) {
      return value;
    }
    const [receiver, property, extra] = value.name.split('.');
    const type =
      extra === undefined && this.records.get(receiver)?.get(property);
    return type
      ? inheritOrigin(
          node('RecordFieldRead', {
            object: inheritOrigin(node('Name', { name: receiver }), value),
            property,
            type,
          }),
          value
        )
      : undefined;
  }

  construct(value, definition) {
    const definitionEnd = sourceOrigin(definition)?.spans?.at(-1)?.[1];
    const callStart = sourceOrigin(value)?.spans?.[0]?.[0];
    const types = value.arguments.map(recordLiteralType);
    if (
      (!this.rust && !(definitionEnd <= callStart)) ||
      types.length !== definition.parameters.length ||
      !types.every(Boolean)
    ) {
      return undefined;
    }
    const fields = new Map();
    for (const { name, parameter, type } of definition.fields) {
      const actual = types[definition.parameters.indexOf(parameter)];
      if (!matchesField(type, actual, this.rust)) {
        return undefined;
      }
      fields.set(name, actual);
    }
    const observed = this.observed.get(definition.name) ?? fields;
    this.observed.set(
      definition.name,
      new Map(
        [...observed].filter(([field, type]) => fields.get(field) === type)
      )
    );
    return fields;
  }

  // Older Python and C# versions join explicitly converted parts with +.
  // Preserve the tree until inference can group text and arithmetic.
  printedText(value) {
    if (value.kind === 'Text' || value.kind === 'Interpolation') {
      return this.printed(value);
    }
    if (value.kind !== 'Binary' || value.operator !== 'add') {
      return undefined;
    }
    const left = this.printedText(value.left);
    const right = this.printedText(value.right);
    return left && right && inheritOrigin({ ...value, left, right }, value);
  }

  printed(value) {
    if (value.kind === 'Binary') {
      return this.printedText(value) ?? this.scalar(value);
    }
    if (value.kind === 'Interpolation') {
      const parts = value.parts.map((part) => this.printed(part));
      return parts.every(Boolean)
        ? inheritOrigin({ ...value, parts }, value)
        : undefined;
    }
    if (value.kind === 'Call') {
      return this.convertedBoolean(value) ?? this.convertedNumber(value);
    }
    const scalar = this.scalar(value);
    return scalar?.kind === 'RecordFieldRead' &&
      (scalar.type === 'boolean' ||
        (this.language === 'csharp' && scalar.type !== 'text'))
      ? undefined
      : scalar;
  }

  convertedBoolean(value) {
    if (
      value.callee ===
        (this.language === 'python' ? '.lower' : '.ToLowerInvariant') &&
      value.arguments.length === 1
    ) {
      const [text] = value.arguments;
      if (text.kind === 'Interpolation' && text.parts.length === 1) {
        const field = this.scalar(text.parts[0]);
        if (field?.kind === 'RecordFieldRead' && field.type === 'boolean') {
          return field;
        }
      }
    }
    return undefined;
  }

  convertedNumber(value) {
    if (
      this.language === 'csharp' &&
      value.callee === 'System.Convert.ToString'
    ) {
      const [input, culture] = value.arguments;
      if (
        value.arguments.length !== 2 ||
        culture.kind !== 'Name' ||
        culture.name !== 'System.Globalization.CultureInfo.InvariantCulture'
      ) {
        return undefined;
      }
      const field = this.scalar(input);
      return field?.kind === 'RecordFieldRead' &&
        ['integer', 'real'].includes(field.type)
        ? field
        : undefined;
    }
    return undefined;
  }

  statement(statement) {
    if (statement.kind === 'Comment' || statement.kind === 'Blank') {
      return statement;
    }
    if (!statement.value) {
      return undefined;
    }
    if (statement.kind === 'Print') {
      const value = ['python', 'csharp'].includes(this.language)
        ? this.printed(statement.value)
        : this.scalar(statement.value);
      return value && inheritOrigin({ ...statement, value }, statement);
    }
    if (
      statement.kind === 'PropertyAssignment' &&
      statement.object.kind === 'Name'
    ) {
      return this.fieldWrite(statement);
    }
    if (
      statement.kind !== 'Declaration' ||
      this.types.has(statement.name) ||
      this.names.has(neutralName(statement.name))
    ) {
      return undefined;
    }
    return this.declaration(statement);
  }

  fieldWrite(statement) {
    const type = this.records
      .get(statement.object.name)
      ?.get(statement.property);
    const value = this.scalar(statement.value);
    return type && type === this.scalarType(value)
      ? inheritOrigin(
          { ...statement, kind: 'RecordFieldWrite', value },
          statement
        )
      : undefined;
  }

  declaration(statement) {
    this.names.add(neutralName(statement.name));
    const definition =
      statement.value.kind === 'Call' &&
      this.constructors.get(statement.value.callee);
    if (!definition) {
      const value = this.scalar(statement.value);
      if (value) {
        this.scalars.set(statement.name, this.scalarType(value) ?? 'text');
        return inheritOrigin({ ...statement, value }, statement);
      }
      return undefined;
    }
    const fields = this.construct(statement.value, definition);
    if (!fields) {
      return undefined;
    }
    this.records.set(statement.name, fields);
    const value = inheritOrigin(
      node('RecordConstruction', {
        record: definition.name,
        arguments: statement.value.arguments,
      }),
      statement.value
    );
    return inheritOrigin({ ...statement, value }, statement);
  }

  typedDefinition(definition) {
    const observed = this.observed.get(definition.name);
    if (!observed?.size) {
      return definition;
    }
    const fields = definition.fields.map((field) => {
      const type = observed.get(field.name) ?? field.type;
      return type ? inheritOrigin({ ...field, type }, field) : field;
    });
    return inheritOrigin({ ...definition, fields }, definition);
  }
}

export function recognizeRecordInstances(program, { from } = {}) {
  const definitions = (program.definitions ?? []).filter(
    ({ kind }) => kind === 'RecordDefinition'
  );
  if (!definitions.length || !from) {
    return program;
  }
  const language = languageSyntax(from).id;
  const rust = language === 'rust';
  if (
    program.definitions.some(({ name }) => !rust && name === 'console') ||
    program.imports.length ||
    program.functions.length ||
    (!rust && !['csharp', 'dart'].includes(language) && program.mainComments)
  ) {
    return program;
  }
  const scope = new RecordScope(definitions, language);
  const original = program.main.statements;
  if (
    !original.some(
      ({ value }) =>
        value?.kind === 'Call' && scope.constructors.has(value.callee)
    )
  ) {
    return program;
  }
  const sourceAllowed = checkSource(original, language);
  const statements = [];
  for (const statement of original) {
    const next = sourceAllowed(statement) && scope.statement(statement);
    if (!next) {
      return program;
    }
    statements.push(next);
  }
  return inheritOrigin(
    {
      ...program,
      definitions: program.definitions.map((definition) =>
        scope.typedDefinition(definition)
      ),
      main: inheritOrigin({ ...program.main, statements }, program.main),
    },
    program
  );
}
