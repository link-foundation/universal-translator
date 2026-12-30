(module
  (import "env" "print_integer" (func $print (param i64)))
  (import "env" "print_newline" (func $newline))
  (import "env" "absolute_integer" (func $abs (param i64) (result i64)))

  (func $factorial (param $n i64) (result i64)
    block $done
      block $recurse
        local.get $n
        i64.const 1
        i64.gt_s
        br_if $recurse
        i64.const 1
        return
        br $done
      end
    end
    local.get $n
    local.get $n
    i64.const 1
    i64.sub
    call $factorial
    i64.mul
    return)

  (func (export "main")
    i64.const -5
    call $abs
    call $factorial
    call $print
    call $newline))
