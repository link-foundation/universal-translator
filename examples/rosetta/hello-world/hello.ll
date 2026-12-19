@greeting = private unnamed_addr constant [13 x i8] c"Hello world!\00", align 1

declare i32 @puts(ptr)

define i32 @main() {
entry:
  call i32 @puts(ptr @greeting)
  ret i32 0
}
