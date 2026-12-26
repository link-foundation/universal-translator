class Main {
    static int count() {
        return 6 * 7;
    }

    static int double_() {
        return 2 * 11;
    }

    static UtThreadHandle startCount() {
        return CommonLibrary.threadStart(new UtWorker() { public int invoke() { return Main.count(); } });
    }

    static int collect(UtThreadHandle worker) {
        return CommonLibrary.threadJoin(worker);
    }

    public static void main(String[] args) {
        UtThreadHandle first = startCount();
        UtThreadHandle second = CommonLibrary.threadStart(new UtWorker() { public int invoke() { return Main.double_(); } });
        System.out.println(collect(first));
        System.out.println(CommonLibrary.threadJoin(second));
    }
}
