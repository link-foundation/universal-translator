// Print each command-line argument in order.

object Main {
    def main(utNativeArgs: Array[String]): Unit = {
        CommonLibrary.setProcessArguments(utNativeArgs)
        val argumentsList: Array[String] = CommonLibrary.processArguments(false)
        for (argument <- argumentsList) {
            println(argument)
        }
    }
}
