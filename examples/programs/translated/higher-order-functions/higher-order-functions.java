class Main {
    static int double_(int value) {
        return value * 2;
    }

    static int applyTwice(Callable$0 callback, int value) {
        return callback.invoke(callback.invoke(value));
    }

    public static void main(String[] args) {
        Callable$0 operation = new Callable$0() { public int invoke(int arg0) { return Main.double_(arg0); } };
        System.out.println(applyTwice(operation, 7));
        System.out.println(applyTwice(closure$0(), 7));
    }

    private interface Callable$0 { int invoke(int arg0); }

    private static Callable$0 closure$0() {
        return new Callable$0() {
            public int invoke(int value) {
                return value + 3;
            }
        };
    }
}
