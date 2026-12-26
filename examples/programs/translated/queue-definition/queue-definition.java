class Main {
    public static void main(String[] args) {
        Object queue = CommonLibrary.queueCreate();
        CommonLibrary.queueEnqueue(queue, 1);
        CommonLibrary.queueEnqueue(queue, 2);
        System.out.println(CommonLibrary.queuePeek(queue));
        System.out.println(CommonLibrary.queueDequeue(queue));
        System.out.println(CommonLibrary.queueDequeue(queue));
        System.out.println(CommonLibrary.queueSize(queue));
    }
}
