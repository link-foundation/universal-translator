; The host ABI stores the element count in the word before element zero.
declare ptr @calloc(i64, i64)

define private ptr @new_array(i64 %length, i64 %fill) {
entry:
  %words = add i64 %length, 1
  %base = call ptr @calloc(i64 %words, i64 8)
  store i64 %length, ptr %base
  %data = getelementptr i64, ptr %base, i64 1
  %zero = icmp eq i64 %fill, 0
  br i1 %zero, label %done, label %check
check:
  %remaining = phi i64 [ %length, %entry ], [ %index, %initialize ]
  %empty = icmp eq i64 %remaining, 0
  br i1 %empty, label %done, label %initialize
initialize:
  %index = sub i64 %remaining, 1
  %item = getelementptr i64, ptr %data, i64 %index
  store i64 %fill, ptr %item
  br label %check
done:
  ret ptr %data
}
