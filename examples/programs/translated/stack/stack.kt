fun main() {
    val stack = utStackCreate()
    utStackPush(stack, 1)
    utStackPush(stack, 2)
    println(utStackPeek(stack))
    println(utStackPop(stack))
    println(utStackPop(stack))
    println(utStackSize(stack))
}
