@asterisk = private constant [2 x i8] c"*\00"
@line_break = private constant [2 x i8] c"\0A\00"
declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  %length.addr = alloca i64
  %position.addr = alloca i64
  store i64 1, ptr %length.addr
  br label %row
row:
  %length = load i64, ptr %length.addr
  %past_last_row = icmp sgt i64 %length, 5
  br i1 %past_last_row, label %done, label %begin_row
begin_row:
  store i64 1, ptr %position.addr
  br label %column
column:
  %position = load i64, ptr %position.addr
  %limit = load i64, ptr %length.addr
  %past_last_column = icmp sgt i64 %position, %limit
  br i1 %past_last_column, label %end_row, label %emit
emit:
  call i32 (ptr, ...) @printf(ptr @asterisk)
  %current_position = load i64, ptr %position.addr
  %next_position = add i64 %current_position, 1
  store i64 %next_position, ptr %position.addr
  br label %column
end_row:
  call i32 (ptr, ...) @printf(ptr @line_break)
  %current_length = load i64, ptr %length.addr
  %next_length = add i64 %current_length, 1
  store i64 %next_length, ptr %length.addr
  br label %row
done:
  ret i32 0
}
