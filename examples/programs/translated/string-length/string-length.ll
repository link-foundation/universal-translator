; Count the scalar values in a text

declare i32 @printf(ptr, ...)
declare i64 @ut_host_text_scalar_length(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [9 x i8] c"a\F0\9F\98\80e\CC\81\00"
@text.1 = private unnamed_addr constant [1 x i8] c"\00"

define i32 @main() {
entry.0:
  ; @types _ text
  %input.addr = alloca i64
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 8)
  store i64 %t.1, ptr %input.addr
  %t.2 = load i64, ptr %input.addr
  %t.3 = call i64 @ut_host_text_scalar_length(i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.3)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.4 = call i64 @ut_host_text_value(ptr @text.1, i64 0)
  %t.5 = call i64 @ut_host_text_scalar_length(i64 %t.4)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
