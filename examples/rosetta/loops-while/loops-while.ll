@number_line = private constant [6 x i8] c"%lld\0A\00"

declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  %remaining.addr = alloca i64
  store i64 1024, ptr %remaining.addr
  br label %test

test:
  %candidate = load i64, ptr %remaining.addr
  %positive = icmp sgt i64 %candidate, 0
  br i1 %positive, label %halve, label %done

halve:
  %remaining = load i64, ptr %remaining.addr
  call i32 (ptr, ...) @printf(ptr @number_line, i64 %remaining)
  %dividend = load i64, ptr %remaining.addr
  %next = sdiv i64 %dividend, 2
  store i64 %next, ptr %remaining.addr
  br label %test

done:
  ret i32 0
}
