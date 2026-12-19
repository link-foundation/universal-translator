// Independent SQLite versions of the two stdin tasks. Spell out the
// transitions and their targets. Expand only unchanged columns and UNIONs.
function query(table, columns, rows) {
  const values = columns.map((_, i) =>
    table !== 'ut_stream' && !i ? 'ut_read_line()' : 'NULL'
  );
  const select = rows.map(([next, result, changes], i) => {
    const row = [
      next,
      result ?? 'NULL',
      ...columns.map((key) => changes?.[key] ?? key),
    ];
    return `  UNION ALL SELECT ${row.join(', ')} FROM ${table} WHERE ut_pc = ${i}`;
  });
  return [
    `WITH RECURSIVE ${table}(${['ut_pc', 'ut_row', ...columns].join(', ')}) AS (`,
    `  VALUES (${['0', 'NULL', ...values].join(', ')})`,
    ...select,
    `) SELECT ut_row FROM ${table} WHERE ut_row IS NOT NULL`,
  ].join('\n');
}

function comparison() {
  // Compute an unsigned magnitude, then apply the sign at the end.
  const read = `(${query(
    'fn_i_magnitude',
    ['t_line', 'i_value', 'i_pos', 'i_digit'],
    [
      [1, null, { i_value: '0' }],
      [2, null, { i_pos: '0' }],
      ['CASE WHEN (i_pos < ut_scalar_length(t_line)) THEN 3 ELSE 9 END'],
      [4, null, { i_digit: '0' }],
      ['CASE WHEN (i_digit < 10) THEN 5 ELSE 8 END'],
      [
        "CASE WHEN (ut_compare(ut_scalar_at('0123456789', i_digit), ut_scalar_at(t_line, i_pos)) = 0) THEN 6 ELSE 7 END",
      ],
      [7, null, { i_value: '((10 * i_value) + i_digit)' }],
      [4, null, { i_digit: '(i_digit + 1)' }],
      [2, null, { i_pos: '(i_pos + 1)' }],
      [
        "CASE WHEN (ut_compare(ut_scalar_at(t_line, 0), '-') = 0) THEN 10 ELSE 11 END",
      ],
      [12, '(0 - i_value)'],
      [12, 'i_value'],
    ]
  )})`;
  return query(
    'ut_stream',
    ['i_left', 'i_right'],
    [
      [1, null, { i_left: read }],
      [2, null, { i_right: read }],
      ['CASE WHEN (i_left = i_right) THEN 3 ELSE 4 END'],
      [4, "ut_emit('equal')"],
      ['CASE WHEN (i_left > i_right) THEN 5 ELSE 6 END'],
      [6, "ut_emit('greater')"],
      ['CASE WHEN (i_left < i_right) THEN 7 ELSE 8 END'],
      [8, "ut_emit('less')"],
    ]
  );
}

function palindrome() {
  // Advance a separate backwards cursor while scanning Unicode scalars.
  const read = query(
    'fn_t_palindrome',
    ['t_line', 'i_back', 'i_front'],
    [
      [1, null, { i_back: 'ut_scalar_length(t_line)' }],
      [2, null, { i_front: '0' }],
      ['CASE WHEN (i_front < ut_scalar_length(t_line)) THEN 3 ELSE 7 END'],
      [4, null, { i_back: '(i_back - 1)' }],
      [
        'CASE WHEN (ut_compare(ut_scalar_at(t_line, i_back), ut_scalar_at(t_line, i_front)) <> 0) THEN 5 ELSE 6 END',
      ],
      [8, "'no'"],
      [2, null, { i_front: '(i_front + 1)' }],
      [8, "'yes'"],
    ]
  );
  return query('ut_stream', [], [[1, `ut_emit((${read}))`]]);
}

export function inputSqlite(pageid) {
  return `${pageid === 469 ? comparison() : palindrome()};\n`;
}
