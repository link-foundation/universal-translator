(module
  (import "env" "print_integer" (func $print_integer (param i32)))
  (import "env" "print_newline" (func $newline))
  (memory 1)
  (data (i32.const 0) "\00\00\00\00\00\00\f8\7f")

  (func $report (param $missing f64)
    f64.const -0
    f64.const 0
    f64.eq
    call $print_integer
    call $newline

    local.get $missing
    local.get $missing
    f64.ne
    call $print_integer
    call $newline

    local.get $missing
    f64.const 2.5
    f64.lt
    call $print_integer
    call $newline

    f64.const 2.5
    f64.const -0.5
    f64.gt
    call $print_integer
    call $newline

    f64.const -0.5
    f64.const -0.5
    f64.le
    call $print_integer
    call $newline

    f64.const 2.5
    local.get $missing
    f64.ge
    call $print_integer
    call $newline)

  (func (export "main")
    i32.const 0
    f64.load
    call $report))
