@line_format = private constant [6 x i8] c"%lld\0A\00"
declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  %course.addr = alloca i64
  store i64 -4, ptr %course.addr
  br label %cross_zero
cross_zero:
  %first_term = load i64, ptr %course.addr
  %past_first = icmp sgt i64 %first_term, 7
  br i1 %past_first, label %multiples_start, label %first_term_output
first_term_output:
  %first_printed = load i64, ptr %course.addr
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %first_printed)
  %first_current = load i64, ptr %course.addr
  %first_next = add i64 %first_current, 3
  store i64 %first_next, ptr %course.addr
  br label %cross_zero
multiples_start:
  store i64 0, ptr %course.addr
  br label %multiples
multiples:
  %second_term = load i64, ptr %course.addr
  %past_second = icmp sgt i64 %second_term, 10
  br i1 %past_second, label %done, label %second_term_output
second_term_output:
  %second_printed = load i64, ptr %course.addr
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %second_printed)
  %second_current = load i64, ptr %course.addr
  %second_next = add i64 %second_current, 5
  store i64 %second_next, ptr %course.addr
  br label %multiples
done:
  ret i32 0
}
