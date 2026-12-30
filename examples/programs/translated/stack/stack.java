class Main {
    public static void main(String[] args) {
        Object stack = CommonLibrary.stackCreate();
        CommonLibrary.stackPush(stack, 1);
        CommonLibrary.stackPush(stack, 2);
        System.out.println(CommonLibrary.stackPeek(stack));
        System.out.println(CommonLibrary.stackPop(stack));
        System.out.println(CommonLibrary.stackPop(stack));
        System.out.println(CommonLibrary.stackSize(stack));
    }
}
