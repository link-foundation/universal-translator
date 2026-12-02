declare i32 @printf(ptr, ...)
declare i64 @ut_host_join_text(i64, i64)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [1 x i8] c"\00"
@text.1 = private unnamed_addr constant [3 x i8] c"ha\00"
@text.2 = private unnamed_addr constant [2 x i8] c"*\00"

; Repeat a text a given number of times
define i64 @repeat(i64 %text, i64 %count) {
entry.0:
  ; @types text text _ text _
  %text.addr = alloca i64
  %count.addr = alloca i64
  %result.addr = alloca i64
  %index.addr = alloca i64
  store i64 %text, ptr %text.addr
  store i64 %count, ptr %count.addr
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 0)
  store i64 %t.1, ptr %result.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.2 = load i64, ptr %index.addr
  %t.3 = load i64, ptr %count.addr
  %t.4 = icmp sge i64 %t.2, %t.3
  br i1 %t.4, label %L2, label %next.1
next.1:
  %t.5 = load i64, ptr %result.addr
  %t.6 = load i64, ptr %text.addr
  %t.7 = call i64 @ut_host_join_text(i64 %t.5, i64 %t.6)
  store i64 %t.7, ptr %result.addr
  %t.8 = load i64, ptr %index.addr
  %t.9 = add i64 %t.8, 1
  store i64 %t.9, ptr %index.addr
  br label %L1
L2:
  %t.10 = load i64, ptr %result.addr
  ret i64 %t.10
}

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_host_text_value(ptr @text.1, i64 2)
  %t.2 = call i64 @repeat(i64 %t.1, i64 5)
  call void @ut_host_print_text_value(i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.3 = call i64 @ut_host_text_value(ptr @text.2, i64 1)
  %t.4 = call i64 @repeat(i64 %t.3, i64 3)
  call void @ut_host_print_text_value(i64 %t.4)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
