// The C, C++ and Objective-C targets share the same C-compatible table ABI.
const header = `#include <stddef.h>

/* Rows stay valid throughout iteration. Text cells borrow immutable strings
   that outlive the result. Missing and null fields use UT_NULL. */
enum UtKind { UT_NULL, UT_INTEGER, UT_REAL, UT_BOOLEAN, UT_TEXT };
typedef struct {
    enum UtKind kind;
    union { long long integer; double real; int boolean; const char *text; } value;
} UtCell;

typedef struct {
    const void *rows;
    size_t (*size)(const void *);
    UtCell (*field)(const void *, size_t, const char *);
} UtTable;

`;

export function cProjection({ input, row, key }, eager) {
  if (
    ![input, row].every(
      (id) => /^[a-z][a-zA-Z_0-9]*$/u.test(id) && !id.includes('__')
    ) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const table = `table_${input}`;
  const record = `record_${row}`;
  const lookup = `${table}.field(${table}.rows, ${record}, "${key}")`;
  if (eager) {
    return `${
      header
    }/* The output must not overlap the rows. Return the required element count
   without writing if the caller's buffer is too small. */
size_t ut_select(UtTable ${table}, UtCell *out, size_t capacity) {
    size_t count = ${table}.size(${table}.rows);
    if (capacity < count || out == NULL) return count;
    for (size_t ${record} = 0; ${record} < count; ++${record}) {
        out[${record}] = ${lookup};
    }
    return count;
}
`;
  }
  return `${
    header
  }typedef struct { UtTable table; size_t index; int done; } UtCursor;

UtCursor ut_select(UtTable ${table}) {
    UtCursor cursor = { ${table}, 0, 0 };
    return cursor;
}

int ut_next(UtCursor *cursor, UtCell *out) {
    UtTable ${table} = cursor->table;
    if (cursor->done || cursor->index >= ${table}.size(${table}.rows)) {
        cursor->done = 1;
        return 0;
    }
    size_t ${record} = cursor->index++;
    *out = ${lookup};
    return 1;
}
`;
}

export function readCProjection(source) {
  if (!source.startsWith(header)) {
    return;
  }
  const lookup =
    /table_([a-z][a-zA-Z_0-9]*)\.field\(table_[a-zA-Z_0-9]+\.rows, record_([a-z][a-zA-Z_0-9]*), "([A-Za-z_][A-Za-z_0-9 ]*)"\);/u.exec(
      source
    );
  if (lookup) {
    const [, input, row, key] = lookup;
    const slots = { input, row, key };
    const eager = source.includes('size_t ut_select(');
    if (cProjection(slots, eager) === source) {
      return { ...slots, eager };
    }
  }
}
