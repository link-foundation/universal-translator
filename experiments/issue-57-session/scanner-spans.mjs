import { Buffer } from 'node:buffer';

const kotlin = new Set([
  'string_literal',
  'interpolation_expression_start',
  'interpolation_identifier_start',
  'multiline_comment',
  '_backtick_identifier',
  'primary_constructor',
  'callable_reference',
]);
const nim = new Set([
  'block_comment',
  'block_documentation_comment',
  'long_string_literal',
  'exported_symbol',
  'prefix_expression',
  'infix_expression',
  'of_branch',
]);

const matlab = new Set([
  'command_name',
  'command_argument',
  'escape_sequence',
  'string_content',
  'formatting_sequence',
  'postfix_operator',
  'unary_operator',
  'catch_clause',
  'multioutput_variable',
  'row',
]);

const fortran = new Set([
  'string_literal',
  'number_literal',
  'statement_label_reference',
  'do_label_virtual',
  'hollerith_constant',
]);

const php = new Set([
  'heredoc_start',
  'heredoc_end',
  'nowdoc_string',
  'string_content',
  'variable_name',
  'escape_sequence',
  'php_end_tag',
  'php_tag',
  'text',
  'member_access_expression',
  'subscript_expression',
  'dynamic_variable_name',
]);

const csharp = new Set([
  'comment',
  'interpolation',
  'interpolated_string_expression',
  'raw_string_literal',
  'lambda_expression',
  'preproc_if',
]);

const r = new Set(['string_open', 'string_content', 'string_close', 'comment']);

const python = new Set([
  'string_start',
  'string_content',
  'escape_sequence',
  'interpolation',
  'escape_interpolation',
  'string_end',
  'comment',
  'block',
]);

const julia = new Set([
  'block_comment',
  'line_comment',
  'content',
  'escape_sequence',
  'string_interpolation',
  'prefixed_string_literal',
  'prefixed_command_literal',
]);

const d = new Set([
  'directive',
  'comment',
  'int_literal',
  'float_literal',
  'string_literal',
  'not_is',
  'not_in',
  'template_instance',
]);

export function scannerSpans(language, tree, source) {
  const kinds = {
    nasm: new Set([
      'register',
      'call_syntax_expression',
      'preproc_function_def',
      'preproc_def',
      'preproc_expression',
      'binary_expression',
      'assembl_directive_sections',
      'effective_address',
    ]),
    scala: new Set([
      'quote_expression',
      'string',
      'interpolated_string',
      'interpolation',
      'block_comment',
      'using_directive',
      'comment',
      'escape_sequence',
      'integer_literal',
      'floating_point_literal',
      'xml_name',
      'end_marker',
      'operator_identifier',
      'indented_block',
    ]),
    perl: new Set([
      'comment',
      'pod',
      'heredoc_content',
      'heredoc_end',
      'heredoc_token',
      'command_heredoc_token',
      'quoted_word_list',
      'string_literal',
      'interpolated_string_literal',
      'command_string',
      'quoted_regexp',
      'match_regexp',
      'substitution_regexp',
      'transliteration_expression',
      'autoquoted_bareword',
      'readline_expression',
      'fileglob_expression',
      'prototype',
      'attribute_value',
      'format_content',
      'data_section',
      'escape_sequence',
      'escaped_delimiter',
      'varname',
    ]),
    bash: new Set([
      'variable_assignment',
      'command_name',
      'comment',
      'variable_name',
      'heredoc_start',
      'heredoc_end',
      'heredoc_body',
      'heredoc_content',
      'regex',
      'file_descriptor',
      'test_operator',
      'extglob_pattern',
      'simple_expansion',
      'expansion',
    ]),
    ruby: new Set([
      'string_content',
      'heredoc_content',
      'heredoc_beginning',
      'heredoc_end',
      'simple_symbol',
      'hash_key_symbol',
      'comment',
      'interpolation',
    ]),
    vb: new Set([
      'comment',
      'preprocessor_directive',
      'inactive_preprocessor_branch',
      'xml_name',
      'xml_attribute_value',
      'interpolated_text',
      'interpolation_format',
      'xml_text',
      'xml_comment',
      'xml_cdata',
      'xml_processing_instruction',
      'xml_declaration',
    ]),
    swift: new Set([
      'raw_string_literal',
      'raw_str_interpolation',
      'custom_operator',
      'multiline_comment',
      'directive',
      'try_operator',
    ]),
    kotlin,
    nim,
    matlab,
    fortran,
    php,
    csharp,
    julia,
    d,
    python,
    r,
  }[language];
  const bytes = Buffer.from(source);
  const spans = [];
  function visit(node) {
    if (kinds.has(node.kind)) {
      const span = bytes.subarray(node.start, node.end).toString();
      // Some expression nodes own any preceding whitespace in the concrete tree.
      spans.push([
        node.kind,
        ['d', 'csharp', 'fortran', 'nim'].includes(language) ||
        (language === 'matlab' && node.kind !== 'string_content')
          ? span.trimStart()
          : span,
      ]);
    }
    for (const child of node.children ?? []) {
      visit(child);
    }
  }
  visit(tree);
  return spans;
}
