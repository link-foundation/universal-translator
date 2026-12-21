// Print each command-line argument in order.

fun main(utNativeArgs: Array<String>) {
    utSetProcessArguments(utNativeArgs)
    val argumentsList = utProcessArguments(false)
    for (argument in argumentsList) {
        println(argument)
    }
}
