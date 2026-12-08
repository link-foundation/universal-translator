@line_format = private constant [6 x i8] c"%lld\0A\00"
declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  %root.addr = alloca i64
  store i64 1, ptr %root.addr
  br label %guard
guard:
  %root = load i64, ptr %root.addr
  %past_limit = icmp sgt i64 %root, 10
  br i1 %past_limit, label %done, label %show_square
show_square:
  %current = load i64, ptr %root.addr
  %other = load i64, ptr %root.addr
  %square = mul i64 %current, %other
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %square)
  %new_root = load i64, ptr %root.addr
  %next = add i64 %new_root, 1
  store i64 %next, ptr %root.addr
  br label %guard
done:
  ret i32 0
}
