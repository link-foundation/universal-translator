@signed_line = private unnamed_addr constant [6 x i8] c"%lld\0A\00", align 1
@print_word = private constant [3 x i8] c"%s\00"
@word = private constant [9 x i8] c"caf\C3\A9\00xyz"
@separator = private constant [2 x i8] c" \00"
@word_line = private constant [4 x i8] c"%s\0A\00"

declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  call i32 (ptr, ...) @printf(ptr @signed_line, i64 -12)
  call i32 (ptr, ...) @printf(ptr @print_word, ptr @word)
  call i32 (ptr, ...) @printf(ptr @separator)
  call i32 (ptr, ...) @printf(ptr @word_line, ptr @word)
  ret i32 0
}
