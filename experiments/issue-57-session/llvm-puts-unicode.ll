@label = private constant [13 x i8] c"caf\C3\A9\00ignored"

declare i32 @puts(ptr)

define i32 @main() {
start:
  call i32 @puts(ptr @label)
  ret i32 0
}
