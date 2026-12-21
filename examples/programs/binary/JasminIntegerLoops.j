.class public JasminIntegerLoops
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
  .limit stack 2
  .limit locals 4
  iconst_3
  istore_1
outer:
  iload_1
  ifle done
  iconst_0
  istore_2
inner:
  iload_2
  iconst_2
  if_icmpge next
  iload_1
  iload_2
  iadd
  istore_3
  getstatic java/lang/System/out Ljava/io/PrintStream;
  iload_3
  invokevirtual java/io/PrintStream/println(I)V
  iinc 2 1
  goto inner
next:
  iinc 1 -2
  goto outer
done:
  iload_1
  iconst_0
  if_icmplt stop
  getstatic java/lang/System/out Ljava/io/PrintStream;
  iconst_5
  invokevirtual java/io/PrintStream/println(I)V
  iinc 1 -1
  goto done
stop:
  return
.end method
