import { neutralName } from '../meta/names.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { grammarLanguageIds, languageSyntax } from './languages.js';
import { supportsRecords, validRecord } from './record-model.js';
import { recordLiteralType } from './record-instances.js';
import { splitVersion } from './versions.js';

// Only a closed, straight-line program may lose its record definitions.
// No general Name, call, nested scope or alias is accepted. Boolean fields
// can only be copied or printed, so use their portable output spelling.
function literal(value) {
  const sort = recordLiteralType(value);
  if (!sort) {
    return undefined;
  }
  const expression =
    sort === 'boolean'
      ? inheritOrigin(
          { kind: 'Text', value: String(value.value), type: 'text' },
          value
        )
      : value;
  return { sort, expression };
}

class LocalFields {
  constructor(definitions) {
    this.types = new Map(
      definitions.map((definition) => [definition.name, definition])
    );
    this.used = new Set();
    this.instances = new Map();
    this.names = new Set();
    this.statements = [];
    this.unread = new Set();
  }

  declare(statement) {
    const { name, value } = statement;
    const definition = this.types.get(value?.record);
    if (
      !definition ||
      !name ||
      this.instances.has(name) ||
      value.kind !== 'RecordConstruction' ||
      value.arguments?.length !== definition.parameters.length
    ) {
      return false;
    }
    const fields = new Map();
    for (const field of definition.fields) {
      const initial = literal(
        value.arguments[definition.parameters.indexOf(field.parameter)]
      );
      const local = neutralName(`${name}_${field.name}`);
      if (
        !initial ||
        (field.type && field.type !== initial.sort) ||
        !local ||
        this.names.has(local)
      ) {
        return false;
      }
      this.names.add(local);
      const declaration = inheritOrigin(
        {
          kind: 'Declaration',
          name: local,
          value: initial.expression,
          type: initial.expression.type ?? initial.sort,
          mutable: false,
        },
        statement
      );
      this.statements.push(declaration);
      fields.set(field.name, { declaration, sort: initial.sort });
      this.unread.add(declaration);
    }
    this.instances.set(name, fields);
    this.used.add(definition.name);
    return true;
  }

  field(node) {
    return (
      node.object?.kind === 'Name' &&
      this.instances.get(node.object.name)?.get(node.property)
    );
  }

  expression(value) {
    if (value?.kind === 'RecordFieldRead') {
      const field = this.field(value);
      if (!field || (value.type && value.type !== field.sort)) {
        return undefined;
      }
      const { name, type } = field.declaration;
      this.unread.delete(field.declaration);
      return {
        sort: field.sort,
        expression: inheritOrigin({ kind: 'Name', name, type }, value),
      };
    }
    if (
      value?.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(value.operator)
    ) {
      const left = this.expression(value.left);
      const right = this.expression(value.right);
      if (
        left &&
        left.sort === right?.sort &&
        ['integer', 'real'].includes(left.sort)
      ) {
        return {
          sort: left.sort,
          expression: inheritOrigin(
            { ...value, left: left.expression, right: right.expression },
            value
          ),
        };
      }
      return undefined;
    }
    return literal(value);
  }

  write(statement) {
    const field = this.field(statement);
    // Resolve reads first, including self-updates and cross-field copies.
    const value = this.expression(statement.value);
    if (!field || !value || field.sort !== value.sort) {
      return false;
    }
    const { declaration } = field;
    // The only expression allowed to replace an unobserved literal is a
    // literal. Arithmetic and other reads stay at the original write.
    if (this.unread.has(declaration) && recordLiteralType(statement.value)) {
      declaration.value = value.expression;
    } else {
      this.unread.delete(declaration);
      declaration.mutable = true;
      this.statements.push(
        inheritOrigin(
          {
            kind: 'Assignment',
            operator: '=',
            name: declaration.name,
            value: value.expression,
          },
          statement
        )
      );
    }
    return true;
  }

  print(statement) {
    const { value } = statement;
    const joined = value?.kind === 'Interpolation';
    const parts = (joined ? value.parts : [value]).map(
      (part) => this.expression(part)?.expression
    );
    if (!parts.every(Boolean)) {
      return false;
    }
    const output = joined
      ? inheritOrigin({ ...value, parts }, value)
      : parts[0];
    this.statements.push(
      inheritOrigin({ ...statement, value: output }, statement)
    );
    return true;
  }

  accept(statement) {
    switch (statement.kind) {
      case 'Comment':
      case 'Blank':
        this.statements.push(statement);
        return true;
      case 'Declaration':
        return this.declare(statement);
      case 'Print':
        return this.print(statement);
      case 'RecordFieldWrite':
        return this.write(statement);
      default:
        return false;
    }
  }
}

function eligible(program) {
  return (
    !program.functions?.length &&
    !program.imports?.length &&
    !program.mainParameters?.length &&
    program.main?.kind === 'Block' &&
    program.definitions.every(
      (definition) =>
        validRecord(definition) &&
        !definition.comments?.length &&
        !definition.constructorComments?.length
    )
  );
}

export function lowerLocalRecords(program, target) {
  if (
    !program.definitions?.length ||
    !eligible(program) ||
    (grammarLanguageIds.includes(splitVersion(target).id) &&
      supportsRecords(languageSyntax(target)))
  ) {
    return program;
  }
  const scope = new LocalFields(program.definitions);
  if (
    !program.main.statements.every((statement) => scope.accept(statement)) ||
    scope.used.size !== program.definitions.length
  ) {
    return program;
  }
  const statements = scope.statements.filter(
    (statement) => !scope.unread.has(statement)
  );
  const main = inheritOrigin({ ...program.main, statements }, program.main);
  const result = { ...program, main };
  delete result.definitions;
  return inheritOrigin(result, program);
}
