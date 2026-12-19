.class public JasminLoopInvariant
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
  .limit stack 5
  .limit locals 4
  ldc2_w 4000000000
  lstore_2
  iconst_0
  istore_1
loop:
  iload_1
  iconst_2
  if_icmpge end
  getstatic java/lang/System/out Ljava/io/PrintStream;
  lload_2
  lconst_1
  ladd
  invokevirtual java/io/PrintStream/println(J)V
  iinc 1 0
  iinc 1 1
  goto loop
end:
  return
.end method
