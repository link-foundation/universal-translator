(module
  (import "env" "print_integer" (func $print (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $outer_continue i32)
    (local $inner_continue i32)
    (local $count i64)
    i32.const -7
    local.set $outer_continue
    loop $outer
      block $end
        i32.const 0
        br_if $end
        local.get $outer_continue
        br_if $end
        i64.const -1
        call $print
        call $newline
      end
      i32.const 1
      local.set $inner_continue
      loop $inner
        local.get $count
        i64.const 1
        i64.add
        local.tee $count
        call $print
        call $newline
        local.get $inner_continue
        i32.const 0
        local.set $inner_continue
        br_if $inner
      end
      local.get $outer_continue
      i32.const 0
      local.set $outer_continue
      br_if $outer
    end
    loop
      i64.const 99
      call $print
      call $newline
    end))
