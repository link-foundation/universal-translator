declare i32 @printf(ptr, ...)

@integer_format = private constant [5 x i8] c"%lld\00"
@newline_format = private constant [2 x i8] c"\0A\00"

define i64 @pick(i64 %value) {
entry:
  %value.addr = alloca i64
  store i64 %value, ptr %value.addr
  %input = load i64, ptr %value.addr
  %negative = icmp slt i64 %input, 0
  br i1 %negative, label %take_negative, label %take_nonnegative
take_negative:
  ret i64 -1
take_nonnegative:
  ret i64 1
}

define i64 @pick_real(double %value) {
entry:
  %value.addr = alloca double
  store double %value, ptr %value.addr
  %input = load double, ptr %value.addr
  %negative = fcmp olt double %input, 0x0000000000000000
  br i1 %negative, label %take_negative, label %take_other
take_negative:
  ret i64 -2
take_other:
  ret i64 2
}

define i32 @main() {
entry:
  %negative = call i64 @pick(i64 -1)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %negative)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %zero = call i64 @pick(i64 0)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %zero)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %ordered = call i64 @pick_real(double 0xBFF0000000000000)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %ordered)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  %nan = fdiv double 0x0000000000000000, 0x0000000000000000
  %unordered = call i64 @pick_real(double %nan)
  call i32 (ptr, ...) @printf(ptr @integer_format, i64 %unordered)
  call i32 (ptr, ...) @printf(ptr @newline_format)
  ret i32 0
}
