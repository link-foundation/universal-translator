; Reverse the scalar values in a text

declare i32 @printf(ptr, ...)
declare i64 @ut_host_join_text(i64, i64)
declare void @ut_host_print_text_value(i64)
declare ptr @ut_host_text_scalar_characters(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [9 x i8] c"a\F0\9F\98\80e\CC\81\00"
@text.1 = private unnamed_addr constant [1 x i8] c"\00"

define i32 @main() {
entry.0:
  ; @types _ text text array<text> _ text
  %input.addr = alloca i64
  %reversed.addr = alloca i64
  %characters.addr = alloca ptr
  %index.addr = alloca i64
  %scalar.addr = alloca i64
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 8)
  store i64 %t.1, ptr %input.addr
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 0)
  store i64 %t.2, ptr %reversed.addr
  %t.3 = load i64, ptr %input.addr
  %t.4 = call ptr @ut_host_text_scalar_characters(i64 %t.3)
  store ptr %t.4, ptr %characters.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.5 = load i64, ptr %index.addr
  %t.6 = load ptr, ptr %characters.addr
  %t.7 = getelementptr i8, ptr %t.6, i64 -8
  %t.8 = load i64, ptr %t.7
  %t.9 = icmp sge i64 %t.5, %t.8
  br i1 %t.9, label %L2, label %next.1
next.1:
  %t.10 = load ptr, ptr %characters.addr
  %t.11 = load i64, ptr %index.addr
  %t.12 = getelementptr i64, ptr %t.10, i64 %t.11
  %t.13 = load i64, ptr %t.12
  store i64 %t.13, ptr %scalar.addr
  %t.14 = load i64, ptr %scalar.addr
  %t.15 = load i64, ptr %reversed.addr
  %t.16 = call i64 @ut_host_join_text(i64 %t.14, i64 %t.15)
  store i64 %t.16, ptr %reversed.addr
  %t.17 = load i64, ptr %index.addr
  %t.18 = add i64 %t.17, 1
  store i64 %t.18, ptr %index.addr
  br label %L1
L2:
  %t.19 = load i64, ptr %reversed.addr
  call void @ut_host_print_text_value(i64 %t.19)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
