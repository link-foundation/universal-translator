@number_line = private constant [6 x i8] c"%lld\0A\00"

declare i32 @printf(ptr, ...)
declare i64 @ut_host_random_below(i64)

define i32 @main() {
entry:
  %chosen.addr = alloca i64
  br label %draw
draw:
  %active = icmp ne i64 1, 0
  br i1 %active, label %first, label %finished
first:
  %sample = call i64 @ut_host_random_below(i64 20)
  store i64 %sample, ptr %chosen.addr
  %display = load i64, ptr %chosen.addr
  call i32 (ptr, ...) @printf(ptr @number_line, i64 %display)
  %candidate = load i64, ptr %chosen.addr
  %more = icmp ne i64 %candidate, 10
  br i1 %more, label %again, label %leave
leave:
  br label %finished
again:
  %second = call i64 @ut_host_random_below(i64 20)
  call i32 (ptr, ...) @printf(ptr @number_line, i64 %second)
  br label %draw
finished:
  ret i32 0
}
