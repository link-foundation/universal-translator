// Print each command-line argument in order.

CommonLibrary.setProcessArguments(this, args)
List<String> argumentsList = CommonLibrary.processArguments(false)
for (argument in argumentsList) {
    println(argument)
}
