class Main {
    static int square(int value) {
        return value * value;
    }

    static int addOne(int value) {
        return value + 1;
    }

    static Callable$0 compose(Callable$0 outer, Callable$0 inner) {
        return closure$0(inner, outer);
    }

    public static void main(String[] args) {
        Callable$0 squareAfterAdd = compose(new Callable$0() { public int invoke(int arg0) { return Main.square(arg0); } }, new Callable$0() { public int invoke(int arg0) { return Main.addOne(arg0); } });
        Callable$0 addAfterSquare = compose(new Callable$0() { public int invoke(int arg0) { return Main.addOne(arg0); } }, new Callable$0() { public int invoke(int arg0) { return Main.square(arg0); } });
        System.out.println(squareAfterAdd.invoke(4));
        System.out.println(addAfterSquare.invoke(4));
        System.out.println(compose(squareAfterAdd, addAfterSquare).invoke(2));
    }

    private interface Callable$0 { int invoke(int arg0); }

    private static Callable$0 closure$0(final Callable$0 inner, final Callable$0 outer) {
        return new Callable$0() {
            public int invoke(int value) {
                return outer.invoke(inner.invoke(value));
            }
        };
    }
}
