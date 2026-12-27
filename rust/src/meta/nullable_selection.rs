//! Lean uses an outer option for row existence. Fortran keeps an unallocated
//! value for a null cell and reports row existence separately.
use regex::Regex;
use std::sync::LazyLock;

static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"table_([a-zA-Z][a-zA-Z0-9_]*)").unwrap());
static ROW: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r" record_([a-zA-Z][a-zA-Z0-9_]*)").unwrap());
static KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"["']([a-zA-Z_][a-zA-Z_0-9 ]*)["']"#).unwrap());

fn lean(table: &str, record: &str, key: &str, eager: bool) -> String {
    let project = format!("(fun {record} => {record} \"{key}\")");
    let (result, receiver) = if eager {
        ("List (Option α)", table.to_owned())
    } else {
        ("Nat → Option (Option α)", format!("fun i => ({table}[i]?)"))
    };
    format!(
        "def project {{α : Type}} ({table} : List (String → Option α)) : {result} :=\n  {receiver}.map {project}\n"
    )
}

const MODULE_HEADER: &str = "module ut_projection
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
";

fn fortran(table: &str, record: &str, key: &str, eager: bool) -> String {
    let result = if eager { "items" } else { "view" };
    let header = format!(
        "contains
  function project({table}, count) result({result})
    procedure(lookup) :: {table}
    integer, intent(in) :: count"
    );
    if eager {
        return format!(
            "{MODULE_HEADER}{header}
    type(cell) :: items(count)
    integer :: {record}
    do {record} = 1, count
      call {table}( &
        {record}, &
        '{key}', &
        items({record}))
    end do
  end function
end module
"
        );
    }
    format!(
        "{MODULE_HEADER}  ! The supplied procedure must remain valid until iteration finishes.
  type cursor
    procedure(lookup), pointer, nopass :: field
    integer :: count, position = 0
  end type
{header}
    type(cursor) :: view
    view%field => {table}
    view%count = count
  end function

  logical function next(view, item)
    type(cursor), intent(inout) :: view
    type(cell), intent(out) :: item
    integer :: {record}
    next = view%position < view%count
    if (.not. next) return
    view%position = view%position + 1
    {record} = view%position
    call view%field( &
      {record}, &
      '{key}', item)
  end function
end module
"
    )
}

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> Option<String> {
    let table = format!("table_{input}");
    let record = format!("record_{row}");
    match id {
        "lean" => Some(lean(&table, &record, key, eager)),
        "fortran" if table.len() <= 63 && record.len() <= 63 && key.len() <= 100 => {
            Some(fortran(&table, &record, key, eager))
        }
        _ => None,
    }
}
pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let (prefix, snapshot) = match id {
        "lean" => ("def project ", ": List (Option α)"),
        "fortran" => (MODULE_HEADER, "result(items)"),
        _ => return None,
    };
    let code = source.strip_prefix(prefix)?;
    let (_, [input]) = INPUT.captures(code)?.extract();
    let (_, [row]) = ROW.captures(code)?.extract();
    let (_, [key]) = KEY.captures(code)?.extract();
    let eager = source.contains(snapshot);
    (render(input, row, key, eager, id)? == source).then_some((input, row, key, eager))
}
