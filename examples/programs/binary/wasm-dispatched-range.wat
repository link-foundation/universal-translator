(module
  (import "env" "print_integer" (func $print (param i64)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    (local $cursor i64) (local $term i64) (local $unset i64) (local $pc i32)
    loop $dispatch
      block $done
        block $test
          block $start
            local.get $pc
            br_table $start $test $done $start
          end
          i64.const 3
          local.set $cursor
        end
        local.get $cursor
        i64.const -1
        i64.le_s
        br_if $done
        local.get $cursor
        local.set $term
        local.get $term
        call $print
        call $newline
        local.get $cursor
        i64.const -2
        i64.add
        local.set $cursor
        i32.const 1
        local.set $pc
        br $dispatch
      end
      local.get $unset
      call $print
      call $newline
      return
    end
  )
)
