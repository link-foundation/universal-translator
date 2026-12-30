// Value kinds and host signatures for the binary WebAssembly reader.
import { collectionOperations } from '../meta/collections.js';
import { ioOperations } from '../meta/io.js';
import { machineTextLengths } from './machine-io.js';

const integerValue = 'integer';
const i32Value = 'i32 integer';
const realValue = 'real';
const textValue = 'text';
const fileBytesValue = 'file bytes';

const isHandle = (kind) =>
  [
    textValue,
    fileBytesValue,
    'text array',
    'integer array',
    'real array',
    'real bits',
  ].includes(kind);

const hostImports = new Map([
  ['print_integer', { instruction: ['print-integer'], params: [integerValue] }],
  [
    'print_real',
    { instruction: ['print-real'], params: [realValue], expects: realValue },
  ],
  ['print_newline', { instruction: ['print-newline'], params: [] }],
  ['print_text', { instruction: ['print-text'], params: [i32Value, i32Value] }],
  [
    'print_error_text',
    { instruction: ['print-error-text'], params: [i32Value, i32Value] },
  ],
  [
    'text_value',
    {
      instruction: ['text-value'],
      params: [i32Value, i32Value],
      result: textValue,
    },
  ],
  [
    'print_text_value',
    {
      instruction: ['print-text-value'],
      params: [integerValue],
      expects: textValue,
    },
  ],
  ...['read_character', 'read_line'].map((name) => [
    name,
    { instruction: ['host-io', name], params: [], result: textValue },
  ]),
  [
    'read_file',
    {
      instruction: ['host-io', 'read_file'],
      params: [integerValue],
      expects: textValue,
      result: textValue,
    },
  ],
  [
    'write_file',
    {
      instruction: ['host-io', 'write_file'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: integerValue,
    },
  ],
  [
    'read_file_bytes_into_array',
    {
      instruction: ['host-io', 'read_file_bytes'],
      params: [integerValue],
      expects: textValue,
      result: 'integer array',
    },
  ],
  [
    'write_file_bytes_from_array',
    {
      instruction: ['host-io', 'write_file_bytes'],
      params: [integerValue, integerValue],
      expects: [textValue, 'integer array'],
      result: integerValue,
    },
  ],
  // The unsuffixed imports use opaque handles, never linear-memory addresses.
  [
    'read_file_bytes',
    {
      instruction: ['host-io', 'read_file_bytes'],
      params: [integerValue],
      expects: textValue,
      result: fileBytesValue,
    },
  ],
  [
    'write_file_bytes',
    {
      instruction: ['host-io', 'write_file_bytes'],
      params: [integerValue, integerValue],
      expects: [textValue, fileBytesValue],
      result: integerValue,
    },
  ],
  [
    'join_text',
    {
      instruction: ['host-io', 'join_text'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: textValue,
    },
  ],
  ...[
    // Integer collections use i64 handles. Map keys carry a text handle.
    ['map_keys', integerValue, 'text array'],
    ['read_file_lines', textValue, 'text array'],
    ...[...ioOperations]
      .filter(([kind, spec]) => spec.filesystem || kind === 'AppendFile')
      .map(([, spec]) => [
        spec.name.replaceAll('-', '_'),
        spec.parameters.map((param) =>
          param === 'size' ? integerValue : textValue
        ),
        spec.result === 'array<text>'
          ? 'text array'
          : spec.result === 'text'
            ? textValue
            : integerValue,
      ]),
    ['process_arguments', integerValue, 'text array'],
    ['text_scalar_characters', textValue, 'text array'],
    ...[...collectionOperations]
      .filter(([, spec]) => !spec.result.startsWith('array'))
      .map(([op, spec]) => [
        op.replaceAll('-', '_'),
        Array.from({ length: spec.arity }, (_, i) =>
          spec.key && i === 1 ? textValue : integerValue
        ),
        integerValue,
      ]),
    ['text_scalar_at', [textValue, integerValue], textValue],
    ['text_scalar_slice', [textValue, integerValue, integerValue], textValue],
    ['thread_start', integerValue, integerValue],
    ['thread_join', integerValue, integerValue],
    ['tcp_listen', [textValue, integerValue], integerValue],
    ['tcp_connect', [textValue, integerValue], integerValue],
    ['tcp_local_port', integerValue, integerValue],
    ['tcp_accept', integerValue, integerValue],
    ['tcp_send', [integerValue, textValue], integerValue],
    ['tcp_receive', [integerValue, integerValue], textValue],
    ['tcp_close', integerValue, integerValue],
    ['show_integer', integerValue, textValue],
    ['show_boolean', integerValue, textValue],
    ['absolute_integer', integerValue, integerValue],
    ['read_byte', [], integerValue],
    ['write_byte', integerValue, integerValue],
    ['random_below', integerValue, integerValue],
    ...[...machineTextLengths.keys()].map((name) => [
      name,
      textValue,
      integerValue,
    ]),
  ].map(([name, expects, result]) => [
    name,
    {
      instruction: ['host-io', name],
      params: Array(Array.isArray(expects) ? expects.length : 1).fill(
        integerValue
      ),
      expects,
      result,
    },
  ]),
  [
    'text_scalar_compare',
    {
      instruction: ['host-io', 'text_scalar_compare'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: integerValue,
    },
  ],
]);
const narrowPrint = {
  instruction: ['print-integer'],
  params: [i32Value],
  expects: i32Value,
};

const i64 = 0x7e;
const i32 = 0x7f;
const f64 = 0x7c;

function readNumericType(reader, message, allowReal = true) {
  switch (reader.byte()) {
    case i32:
      return i32Value;
    case i64:
      return integerValue;
    case f64:
      if (allowReal) {
        return realValue;
      }
      break;
  }
  throw reader.error(message);
}

function readType(reader) {
  reader.expect(0x60, 'expected a function type');
  const params = reader.vector(() =>
    readNumericType(reader, 'unsupported function parameter types')
  );
  const results = reader.vector(() =>
    readNumericType(reader, 'only i32, i64 and f64 results are supported')
  );
  if (results.length > 1) {
    throw reader.error('multiple function results are unsupported');
  }
  return { params, result: results[0] };
}

function signature(reader, types) {
  const type = types[reader.uint()];
  if (!type) {
    throw reader.error('unknown function type');
  }
  return type;
}

function readImport(reader, types) {
  const module = reader.name();
  const field = reader.name();
  reader.expect(0, 'only function imports are supported');
  const type = signature(reader, types);
  const host =
    field === 'print_integer' && type.params[0] === i32Value
      ? narrowPrint
      : hostImports.get(field);
  if (
    module !== 'env' ||
    !host ||
    type.result !== (host.result ? integerValue : undefined) ||
    type.params.length !== host.params.length ||
    !type.params.every((parameter, index) => parameter === host.params[index])
  ) {
    throw reader.error(`unsupported function import ${module}.${field}`);
  }
  return host;
}

export {
  readNumericType,
  readType,
  signature,
  readImport,
  integerValue,
  i32Value,
  realValue,
  textValue,
  isHandle,
  hostImports,
  narrowPrint,
};
