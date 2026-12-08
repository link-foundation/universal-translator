; Check if a text reads the same in both directions

declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_text_scalar_at(i64, i64)
declare i64 @ut_host_text_scalar_length(i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [3 x i8] c"no\00"
@text.1 = private unnamed_addr constant [4 x i8] c"yes\00"
@text.2 = private unnamed_addr constant [10 x i8] c"\F0\9F\98\80a\F0\9F\98\80\00"
@text.3 = private unnamed_addr constant [7 x i8] c"\F0\9F\98\80ab\00"
@text.4 = private unnamed_addr constant [1 x i8] c"\00"

define i64 @palindrome(i64 %input) {
entry.0:
  ; @types text text _ _ text text
  %input.addr = alloca i64
  %size.addr = alloca i64
  %index.addr = alloca i64
  %first.addr = alloca i64
  %last.addr = alloca i64
  store i64 %input, ptr %input.addr
  %t.1 = load i64, ptr %input.addr
  %t.2 = call i64 @ut_host_text_scalar_length(i64 %t.1)
  store i64 %t.2, ptr %size.addr
  store i64 0, ptr %index.addr
  br label %L1
L1:
  %t.3 = load i64, ptr %index.addr
  %t.4 = load i64, ptr %size.addr
  %t.5 = icmp sge i64 %t.3, %t.4
  br i1 %t.5, label %L2, label %next.1
next.1:
  %t.6 = load i64, ptr %input.addr
  %t.7 = load i64, ptr %index.addr
  %t.8 = call i64 @ut_host_text_scalar_at(i64 %t.6, i64 %t.7)
  store i64 %t.8, ptr %first.addr
  %t.9 = load i64, ptr %input.addr
  %t.10 = load i64, ptr %size.addr
  %t.11 = load i64, ptr %index.addr
  %t.12 = sub i64 %t.10, %t.11
  %t.13 = sub i64 %t.12, 1
  %t.14 = call i64 @ut_host_text_scalar_at(i64 %t.9, i64 %t.13)
  store i64 %t.14, ptr %last.addr
  %t.15 = load i64, ptr %first.addr
  %t.16 = load i64, ptr %last.addr
  %t.17 = icmp eq i64 %t.15, %t.16
  br i1 %t.17, label %L3, label %next.2
next.2:
  %t.18 = call i64 @ut_host_text_value(ptr @text.0, i64 2)
  ret i64 %t.18
dead.3:
  br label %L4
L3:
  br label %L4
L4:
  %t.19 = load i64, ptr %index.addr
  %t.20 = add i64 %t.19, 1
  store i64 %t.20, ptr %index.addr
  br label %L1
L2:
  %t.21 = call i64 @ut_host_text_value(ptr @text.1, i64 3)
  ret i64 %t.21
}

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_host_text_value(ptr @text.2, i64 9)
  %t.2 = call i64 @palindrome(i64 %t.1)
  call void @ut_host_print_text_value(i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.3 = call i64 @ut_host_text_value(ptr @text.3, i64 6)
  %t.4 = call i64 @palindrome(i64 %t.3)
  call void @ut_host_print_text_value(i64 %t.4)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.5 = call i64 @ut_host_text_value(ptr @text.4, i64 0)
  %t.6 = call i64 @palindrome(i64 %t.5)
  call void @ut_host_print_text_value(i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
