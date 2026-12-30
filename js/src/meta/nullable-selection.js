// Lean's outer option denotes an existing row and the inner option a cell.
function lean(table, record, key, eager) {
  const project = `(fun ${record} => ${record} "${key}")`;
  const result = eager ? 'List (Option α)' : 'Nat → Option (Option α)';
  const receiver = eager ? table : `(${table}[i]?)`;
  const delay = eager ? '' : 'fun i => ';
  return `def project {α : Type} (${table} : List (String → Option α)) : ${result} :=
  ${delay}${receiver}.map ${project}
`;
}

// A host supplies a one-based field lookup. An unallocated value is SQL NULL.
// The deferred view borrows that procedure for its lifetime.
const moduleHeader = `module ut_projection
  implicit none
  type cell
    class(*), allocatable :: value
  end type
  abstract interface
    subroutine lookup(index, key, item)
      import cell
      integer, intent(in) :: index
      character(*), intent(in) :: key
      type(cell), intent(out) :: item
    end subroutine
  end interface
`;

function fortran(table, record, key, eager) {
  const result = eager ? 'items' : 'view';
  const header = `contains
  function project(${table}, count) result(${result})
    procedure(lookup) :: ${table}
    integer, intent(in) :: count`;
  if (eager) {
    return `${moduleHeader}${header}
    type(cell) :: items(count)
    integer :: ${record}
    do ${record} = 1, count
      call ${table}( &
        ${record}, &
        '${key}', &
        items(${record}))
    end do
  end function
end module
`;
  }
  return `${moduleHeader}  ! The supplied procedure must remain valid until iteration finishes.
  type cursor
    procedure(lookup), pointer, nopass :: field
    integer :: count, position = 0
  end type
${header}
    type(cursor) :: view
    view%field => ${table}
    view%count = count
  end function

  logical function next(view, item)
    type(cursor), intent(inout) :: view
    type(cell), intent(out) :: item
    integer :: ${record}
    next = view%position < view%count
    if (.not. next) return
    view%position = view%position + 1
    ${record} = view%position
    call view%field( &
      ${record}, &
      '${key}', item)
  end function
end module
`;
}

export function nullableProjection({ input, row, key }, eager, id) {
  if (
    ![input, row].every((x) => /^[a-zA-Z][a-zA-Z0-9_]*$/u.test(x)) ||
    !/^[a-zA-Z_][a-zA-Z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  if (
    id === 'fortran' &&
    (input.length > 57 || row.length > 56 || key.length > 100)
  ) {
    return;
  }
  const render = id === 'lean' ? lean : fortran;
  return render(`table_${input}`, `record_${row}`, key, eager);
}

export function readNullableProjection(source, id) {
  const isLean = id === 'lean';
  if (!source.startsWith(isLean ? 'def project ' : moduleHeader)) {
    return;
  }
  const input = /table_([a-zA-Z][a-zA-Z0-9_]*)/u.exec(source)?.[1];
  const row = / record_([a-zA-Z][a-zA-Z0-9_]*)/u.exec(source)?.[1];
  const key = /["']([a-zA-Z_][a-zA-Z_0-9 ]*)["']/u.exec(source)?.[1];
  if (!input || !row || !key) {
    return;
  }
  const eager = source.includes(isLean ? ': List (Option α)' : 'result(items)');
  const slots = { input, row, key };
  if (nullableProjection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}
