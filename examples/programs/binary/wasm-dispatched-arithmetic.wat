(module
  (import "env" "print_integer" (func $print (param i64)))
  (import "env" "print_newline" (func $newline))

  ;; Add the decimal digits of 123 and the quotient 123 / 10.
  (func (export "main")
    (local $total i64) (local $number i64) (local $pc i32)
    loop $dispatch
      block $done
        block $test
          block $start
            local.get $pc
            br_table $start $test $done $start
          end
          i64.const 123
          local.set $number
          local.get $total
          local.get $number
          i64.const 10
          i64.div_s
          i64.add
          local.set $total
        end
        local.get $number
        i64.const 0
        i64.le_s
        br_if $done
        local.get $total
        local.get $number
        i64.const 10
        i64.rem_s
        i64.add
        local.set $total
        local.get $number
        i64.const 10
        i64.div_s
        local.set $number
        i32.const 1
        local.set $pc
        br $dispatch
      end
      local.get $total
      call $print
      call $newline
      return
    end))
