// Print each command-line argument in order.

class Main {
    public static void main(String[] utNativeArgs) {
        CommonLibrary.setProcessArguments(utNativeArgs);
        String[] argumentsList = CommonLibrary.processArguments(false);
        for (String argument : argumentsList) {
            System.out.println(argument);
        }
    }
}
