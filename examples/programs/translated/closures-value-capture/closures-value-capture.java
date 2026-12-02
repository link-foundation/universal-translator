class Main {
    static Callable$0 makeAdder(int offset) {
        int scale = 2;
        Callable$0 add = closure$0(offset, scale);
        return add;
    }

    public static void main(String[] args) {
        Callable$0 addSix = makeAdder(3);
        Callable$0 addTen = makeAdder(5);
        System.out.println(addSix.invoke(10));
        System.out.println(addTen.invoke(10));
        System.out.println(addSix.invoke(20));
    }

    private interface Callable$0 { int invoke(int arg0); }

    private static Callable$0 closure$0(final int offset, final int scale) {
        return new Callable$0() {
            public int invoke(int value) {
                return value + offset * scale;
            }
        };
    }
}
