(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "thread_join" (func $ut.thread_join (param i64) (result i64)))
  (import "env" "thread_start" (func $ut.thread_start (param i64) (result i64)))
  (memory (export "memory") 256)
  (export "ut_worker_dispatch" (func $ut_worker_dispatch))

  (func $ut_worker_dispatch (param $ut_worker_tag i64) (result i64)
    block $L4
    block $L3
    block $L2
    block $L1
    local.get $ut_worker_tag
    i64.const 0
    i64.ne
    br_if $L1
    call $count
    return
    br $L2
    end ;; L1
    end ;; L2
    local.get $ut_worker_tag
    i64.const 1
    i64.ne
    br_if $L3
    call $double
    return
    br $L4
    end ;; L3
    end ;; L4
    i64.const 0
    return
  )

  (func $count (result i64)
    i64.const 6
    i64.const 7
    i64.mul
    return
  )

  (func $double (result i64)
    i64.const 2
    i64.const 11
    i64.mul
    return
  )

  (func $start_count (result i64)
    i64.const 0
    call $ut.thread_start
    return
  )

  (func $collect (param $worker i64) (result i64)
    local.get $worker
    call $ut.thread_join
    return
  )

  (func $main (export "main")
    (local $first i64)
    (local $second i64)
    call $start_count
    local.set $first
    i64.const 1
    call $ut.thread_start
    local.set $second
    local.get $first
    call $collect
    call $print_integer
    call $print_newline
    local.get $second
    call $ut.thread_join
    call $print_integer
    call $print_newline
    return
  )
)
