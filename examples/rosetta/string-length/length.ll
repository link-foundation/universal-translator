@text.7 = private constant [8 x i8] c"m\C3\B8\C3\B8se\00"
@text.13 = private constant [29 x i8] c"\F0\9D\94\98\F0\9D\94\AB\F0\9D\94\A6\F0\9D\94\A0\F0\9D\94\AC\F0\9D\94\A1\F0\9D\94\A2\00"
@text.5 = private constant [15 x i8] c"J\CC\B2o\CC\B2s\CC\B2e\CC\81\CC\B2\00"
@text.0 = private constant [1 x i8] c"\00"
@integer_format = private constant [5 x i8] c"%lld\00"
@newline_format = private constant [2 x i8] c"\0A\00"

declare i64 @ut_host_text_value(ptr, i64)
declare i64 @ut_host_text_scalar_length(i64)
declare i64 @ut_host_text_utf8_length(i64)
declare i32 @printf(ptr, ...)

define void @report(i64 %sample) {
entry:
  ; @types _ text
  %sample.addr = alloca i64
  store i64 %sample, ptr %sample.addr
  %scalar_input = load i64, ptr %sample.addr
  %scalar_count = call i64 @ut_host_text_scalar_length(i64 %scalar_input)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %scalar_count)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %byte_input = load i64, ptr %sample.addr
  %byte_count = call i64 @ut_host_text_utf8_length(i64 %byte_input)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %byte_count)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret void
}

define i32 @main() {
entry:
  %0 = call i64 @ut_host_text_value(ptr @text.7, i64 7)
  call void @report(i64 %0)
  %second = call i64 @ut_host_text_value(ptr @text.13, i64 28)
  call void @report(i64 %second)
  %third = call i64 @ut_host_text_value(ptr @text.5, i64 14)
  call void @report(i64 %third)
  %empty = call i64 @ut_host_text_value(ptr @text.0, i64 0)
  call void @report(i64 %empty)
  ret i32 0
}
