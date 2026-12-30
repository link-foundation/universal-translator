(module
  (import "env" "show_integer" (func $show (param i64) (result i64)))
  (import "env" "join_text" (func $join (param i64 i64) (result i64)))
  (import "env" "print_text_value" (func $print (param i64)))
  (func (export "main")
    (local $count i64) (local $pc i32)
    loop $dispatch
      block $end
        block $test
        block $start
          local.get $pc
          br_table $start $test $end $start
        end
        i64.const 1
        local.set $count
        end
        local.get $count
        i64.const 0
        i64.le_s
        br_if $end
        i64.const 42
        call $show
        i64.const 75
        i64.const -1
        i64.xor
        i64.const 1
        i64.add
        call $show
        call $join
        call $print
        local.get $count
        i64.const 1
        i64.sub
        local.set $count
        i32.const 1
        local.set $pc
        br $dispatch
      end
      return
    end))
