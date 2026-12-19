(module
  (import "env" "print_text" (func $mark (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (memory (export "memory") 1)
  (data (i32.const 16) "*")

  (func (export "main")
    (local $width i64)
    (local $remaining i64)
    i64.const 1
    local.set $width
    loop $next_line
      local.get $width
      local.set $remaining
      loop $next_mark
        i32.const 16
        i32.const 1
        call $mark
        local.get $remaining
        i64.const 1
        i64.sub
        local.set $remaining
        local.get $remaining
        i64.const 0
        i64.gt_s
        br_if $next_mark
      end
      call $line
      local.get $width
      i64.const 1
      i64.add
      local.set $width
      local.get $width
      i64.const 6
      i64.lt_s
      br_if $next_line
    end
  )
)
