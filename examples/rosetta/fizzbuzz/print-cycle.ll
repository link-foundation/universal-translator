declare i32 @printf(ptr, ...)

@decimal = private unnamed_addr constant [6 x i8] c"%lld\0A\00"
@label = private unnamed_addr constant [4 x i8] c"%s\0A\00"
@combined = private unnamed_addr constant [9 x i8] c"FizzBuzz\00"
@three = private unnamed_addr constant [5 x i8] c"Fizz\00"
@five = private unnamed_addr constant [5 x i8] c"Buzz\00"

define i32 @main() {
entry:
  %current.addr = alloca i64
  store i64 1, ptr %current.addr
  br label %guard
guard:
  %value = load i64, ptr %current.addr
  %end = icmp sgt i64 %value, 100
  br i1 %end, label %done, label %next.1
next.1:
  %toCheckFive = load i64, ptr %current.addr
  %modFive = srem i64 %toCheckFive, 5
  %skipFive = icmp ne i64 %modFive, 0
  br i1 %skipFive, label %ordinary, label %next.2
next.2:
  %toCheckBoth = load i64, ptr %current.addr
  %modBoth = srem i64 %toCheckBoth, 3
  %skipBoth = icmp ne i64 %modBoth, 0
  br i1 %skipBoth, label %onlyFive, label %next.3
next.3:
  call i32 (ptr, ...) @printf(ptr @label, ptr @combined)
  br label %finishFive
onlyFive:
  call i32 (ptr, ...) @printf(ptr @label, ptr @five)
  br label %finishFive
finishFive:
  br label %advance
ordinary:
  %toCheckThree = load i64, ptr %current.addr
  %modThree = srem i64 %toCheckThree, 3
  %skipThree = icmp ne i64 %modThree, 0
  br i1 %skipThree, label %digits, label %next.4
next.4:
  call i32 (ptr, ...) @printf(ptr @label, ptr @three)
  br label %finishOrdinary
digits:
  %toPrint = load i64, ptr %current.addr
  call i32 (ptr, ...) @printf(ptr @decimal, i64 %toPrint)
  br label %finishOrdinary
finishOrdinary:
  br label %advance
advance:
  %old = load i64, ptr %current.addr
  %new = add i64 %old, 1
  store i64 %new, ptr %current.addr
  br label %guard
done:
  ret i32 0
}
