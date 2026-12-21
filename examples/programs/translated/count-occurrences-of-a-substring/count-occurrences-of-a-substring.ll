; Count non-overlapping occurrences of a substring

declare i32 @printf(ptr, ...)
declare i64 @ut_host_text_scalar_length(i64)
declare i64 @ut_host_text_scalar_slice(i64, i64, i64)
declare i64 @ut_host_text_value(ptr, i64)

@integer_format = private unnamed_addr constant [5 x i8] c"%lld\00"
@text_format = private unnamed_addr constant [3 x i8] c"%s\00"
@newline_format = private unnamed_addr constant [2 x i8] c"\0A\00"
@text.0 = private unnamed_addr constant [15 x i8] c"\F0\9F\98\80a\F0\9F\98\80a\F0\9F\98\80\00"
@text.1 = private unnamed_addr constant [6 x i8] c"\F0\9F\98\80a\00"
@text.2 = private unnamed_addr constant [6 x i8] c"aaaaa\00"
@text.3 = private unnamed_addr constant [3 x i8] c"aa\00"
@text.4 = private unnamed_addr constant [5 x i8] c"\F0\9F\98\80\00"
@text.5 = private unnamed_addr constant [1 x i8] c"\00"

define i64 @occurrences(i64 %haystack, i64 %needle) {
entry.0:
  ; @types _ text text _ _ _ _
  %haystack.addr = alloca i64
  %needle.addr = alloca i64
  %width.addr = alloca i64
  %count.addr = alloca i64
  %index.addr = alloca i64
  %size.addr = alloca i64
  store i64 %haystack, ptr %haystack.addr
  store i64 %needle, ptr %needle.addr
  %t.1 = load i64, ptr %needle.addr
  %t.2 = call i64 @ut_host_text_scalar_length(i64 %t.1)
  store i64 %t.2, ptr %width.addr
  %t.3 = load i64, ptr %width.addr
  %t.4 = icmp ne i64 %t.3, 0
  br i1 %t.4, label %L1, label %next.1
next.1:
  ret i64 0
dead.2:
  br label %L2
L1:
  br label %L2
L2:
  store i64 0, ptr %count.addr
  store i64 0, ptr %index.addr
  %t.5 = load i64, ptr %haystack.addr
  %t.6 = call i64 @ut_host_text_scalar_length(i64 %t.5)
  store i64 %t.6, ptr %size.addr
  br label %L3
L3:
  %t.7 = load i64, ptr %index.addr
  %t.8 = load i64, ptr %width.addr
  %t.9 = add i64 %t.7, %t.8
  %t.10 = load i64, ptr %size.addr
  %t.11 = icmp sgt i64 %t.9, %t.10
  br i1 %t.11, label %L4, label %next.3
next.3:
  %t.12 = load i64, ptr %haystack.addr
  %t.13 = load i64, ptr %index.addr
  %t.14 = load i64, ptr %index.addr
  %t.15 = load i64, ptr %width.addr
  %t.16 = add i64 %t.14, %t.15
  %t.17 = call i64 @ut_host_text_scalar_slice(i64 %t.12, i64 %t.13, i64 %t.16)
  %t.18 = load i64, ptr %needle.addr
  %t.19 = icmp ne i64 %t.17, %t.18
  br i1 %t.19, label %L5, label %next.4
next.4:
  %t.20 = load i64, ptr %count.addr
  %t.21 = add i64 %t.20, 1
  store i64 %t.21, ptr %count.addr
  %t.22 = load i64, ptr %index.addr
  %t.23 = load i64, ptr %width.addr
  %t.24 = add i64 %t.22, %t.23
  store i64 %t.24, ptr %index.addr
  br label %L6
L5:
  %t.25 = load i64, ptr %index.addr
  %t.26 = add i64 %t.25, 1
  store i64 %t.26, ptr %index.addr
  br label %L6
L6:
  br label %L3
L4:
  %t.27 = load i64, ptr %count.addr
  ret i64 %t.27
}

define i32 @main() {
entry.0:
  %t.1 = call i64 @ut_host_text_value(ptr @text.0, i64 14)
  %t.2 = call i64 @ut_host_text_value(ptr @text.1, i64 5)
  %t.3 = call i64 @occurrences(i64 %t.1, i64 %t.2)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.3)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.4 = call i64 @ut_host_text_value(ptr @text.2, i64 5)
  %t.5 = call i64 @ut_host_text_value(ptr @text.3, i64 2)
  %t.6 = call i64 @occurrences(i64 %t.4, i64 %t.5)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.6)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %t.7 = call i64 @ut_host_text_value(ptr @text.4, i64 4)
  %t.8 = call i64 @ut_host_text_value(ptr @text.5, i64 0)
  %t.9 = call i64 @occurrences(i64 %t.7, i64 %t.8)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %t.9)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
