class Main {
    static void applyToEach(Callable$0 callback) {
        int[] values = {1, 2, 3};
        for (int value : values) {
            System.out.println(callback.invoke(value));
        }
    }

    public static void main(String[] args) {
        applyToEach(closure$0());
    }

    private interface Callable$0 { int invoke(int arg0); }

    private static Callable$0 closure$0() {
        return new Callable$0() {
            public int invoke(int value) {
                return value * 3;
            }
        };
    }
}
