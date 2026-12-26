object Main {
    def main(args: Array[String]): Unit = {
        val stack = CommonLibrary.stackCreate();
        CommonLibrary.stackPush(stack, 1)
        CommonLibrary.stackPush(stack, 2)
        println(CommonLibrary.stackPeek(stack))
        println(CommonLibrary.stackPop(stack))
        println(CommonLibrary.stackPop(stack))
        println(CommonLibrary.stackSize(stack))
    }
}
