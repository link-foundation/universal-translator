@line_format = private constant [6 x i8] c"%lld\0A\00"
declare i32 @printf(ptr, ...)

define i64 @term(i64 %index) {
entry:
  %remaining.addr = alloca i64
  %older.addr = alloca i64
  %newer.addr = alloca i64
  store i64 %index, ptr %remaining.addr
  store i64 0, ptr %older.addr
  store i64 1, ptr %newer.addr
  br label %guard
guard:
  %remaining = load i64, ptr %remaining.addr
  %finished = icmp sle i64 %remaining, 1
  br i1 %finished, label %done, label %advance
advance:
  %older = load i64, ptr %older.addr
  %newer = load i64, ptr %newer.addr
  %next_older = add i64 %older, %newer
  store i64 %next_older, ptr %older.addr
  %last = load i64, ptr %newer.addr
  %next = load i64, ptr %older.addr
  %next_newer = add i64 %last, %next
  store i64 %next_newer, ptr %newer.addr
  %count = load i64, ptr %remaining.addr
  %next_remaining = sub i64 %count, 2
  store i64 %next_remaining, ptr %remaining.addr
  br label %guard
done:
  %even = load i64, ptr %older.addr
  %parity = load i64, ptr %remaining.addr
  %odd = load i64, ptr %newer.addr
  %neighbor = load i64, ptr %older.addr
  %difference = sub i64 %odd, %neighbor
  %offset = mul i64 %parity, %difference
  %result = add i64 %even, %offset
  ret i64 %result
}

define i32 @main() {
entry:
  %term0 = call i64 @term(i64 0)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term0)
  %term1 = call i64 @term(i64 1)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term1)
  %term2 = call i64 @term(i64 2)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term2)
  %term7 = call i64 @term(i64 7)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term7)
  %term12 = call i64 @term(i64 12)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term12)
  %term20 = call i64 @term(i64 20)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term20)
  %term40 = call i64 @term(i64 40)
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %term40)
  ret i32 0
}
